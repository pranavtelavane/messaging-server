const jwt = require("jsonwebtoken");
const { EventEmitter } = require("events");

const eventEmitter = new EventEmitter();

const users = [];
const messages = [];

module.exports = {
  Query: {
    users: (_, { limit, offset, search }, { user }) => {
      console.log("👤 Query users - Current user:", user);
      console.log("   limit:", limit, "offset:", offset, "search:", search);

      if (!user) return [];

      // remove logged-in user
      let result = users.filter((u) => u.username !== user);

      // apply search
      if (search) {
        const text = search.toLowerCase();
        result = result.filter((u) => u.username.toLowerCase().includes(text));
      }

      console.log("   After filter:", result.length, "users");

      // pagination
      const paginated = result.slice(offset, offset + limit);

      console.log("   Returning", paginated.length, "users");
      return paginated;
    },

    messages: (_, { withUser }, { user }) => {
      console.log(
        "💬 Query messages - Current user:",
        user,
        "With user:",
        withUser,
      );
      console.log("   Total messages in DB:", messages.length);

      if (!user) {
        console.log("   ❌ No user in context, returning empty");
        return [];
      }

      const result = messages.filter(
        (m) =>
          (m.from === user && m.to === withUser) ||
          (m.from === withUser && m.to === user),
      );

      console.log("   ✅ Returning", result.length, "messages:");
      result.forEach((m) =>
        console.log("      -", m.from, "→", m.to, ":", m.content),
      );

      return result;
    },
  },

  Mutation: {
    register: (_, { name, username, password }) => {
      console.log("📝 Registering user:", name, username);
      users.push({ id: Date.now(), name, username, password });
      console.log("   Total users:", users.length);
      return "User registered successfully";
    },

    login: (_, { username, password }) => {
      console.log("🔐 Login attempt:", username);
      const found = users.find(
        (u) => u.username === username && u.password === password,
      );

      if (!found) {
        console.log("   ❌ Invalid credentials");
        throw new Error("Invalid credentials");
      }

      console.log("   ✅ Login successful");
      return jwt.sign({ username }, "SECRET_KEY", { expiresIn: "1h" });
    },

    sendMessage: (_, { to, content }, { user }) => {
      console.log(
        "📤 Send message - From:",
        user,
        "To:",
        to,
        "Content:",
        content,
      );

      if (!user) {
        console.log("   ❌ No user in context");
        throw new Error("Unauthorized");
      }

      const message = {
        id: Date.now().toString(),
        from: user,
        to,
        content,
        createdAt: new Date().toISOString(),
      };

      messages.push(message);
      console.log("   ✅ Message saved. Total messages:", messages.length);
      console.log("   📢 Broadcasting to WebSocket clients...");

      // Emit event
      eventEmitter.emit("MESSAGE_RECEIVED", message);

      return message;
    },
  },

  Subscription: {
    messageReceived: {
      subscribe: async function* (_, __, context) {
        console.log("🟣 NEW SUBSCRIPTION - User:", context.user);

        const queue = [];
        let resolve;
        let promise = new Promise((r) => (resolve = r));

        const listener = (message) => {
          console.log("   🔔 Event received:", message.from, "→", message.to);
          console.log("      Checking if relevant for:", context.user);

          // Deliver to both sender and receiver
          if (message.to === context.user || message.from === context.user) {
            console.log("      ✅ DELIVERING to", context.user);
            queue.push(message);
            resolve();
            promise = new Promise((r) => (resolve = r));
          } else {
            console.log("      ⏭️  SKIPPING (not relevant)");
          }
        };

        eventEmitter.on("MESSAGE_RECEIVED", listener);

        try {
          while (true) {
            if (queue.length > 0) {
              const msg = queue.shift();
              console.log("   📨 YIELDING message to", context.user, ":", msg);
              yield { messageReceived: msg };
            } else {
              await promise;
            }
          }
        } finally {
          eventEmitter.off("MESSAGE_RECEIVED", listener);
          console.log("🔴 SUBSCRIPTION CLOSED - User:", context.user);
        }
      },
    },
  },
};
