const express = require("express");
const cors = require("cors");
const { createServer } = require("http");
const { WebSocketServer } = require("ws");
const { useServer } = require("graphql-ws/use/ws");
const jwt = require("jsonwebtoken");

const { ApolloServer } = require("@apollo/server");
const { expressMiddleware } = require("@apollo/server/express4");
const { makeExecutableSchema } = require("@graphql-tools/schema");
const { InMemoryLRUCache } = require("@apollo/utils.keyvaluecache"); // 🔥 APQ

const typeDefs = require("./schema");
const resolvers = require("./resolvers");

const app = express();
const httpServer = createServer(app);

/* =======================
   CORS
   ======================= */
app.use(
  cors({
    origin: "http://localhost:4200",
    credentials: true,
  })
);

app.use(express.json());

/* =======================
   SHARED GRAPHQL SCHEMA
   ======================= */
const schema = makeExecutableSchema({
  typeDefs,
  resolvers,
});

/* =======================
   WEBSOCKET SERVER
   ======================= */
const wsServer = new WebSocketServer({
  server: httpServer,
  path: "/graphql",
});

useServer(
  {
    schema,

    context: async (ctx) => {
      const auth = ctx.connectionParams?.authorization;
      if (!auth) return { user: null };

      const token = auth.startsWith("Bearer ")
        ? auth.split(" ")[1]
        : auth;

      try {
        const decoded = jwt.verify(token, "SECRET_KEY");
        return { user: decoded.username };
      } catch {
        return { user: null };
      }
    },

    onConnect: () => {
      console.log("🟢 WS CONNECTED");
    },

    onSubscribe: () => {
      console.log("🟡 SUBSCRIPTION STARTED");
    },
  },
  wsServer
);

/* =======================
   APOLLO HTTP SERVER (WITH APQ)
   ======================= */
const apolloServer = new ApolloServer({
  schema,

  // 🔥 AUTOMATIC PERSISTED QUERIES (APQ)
  persistedQueries: {
    cache: new InMemoryLRUCache({
      maxSize: 1000, // number of persisted queries
      ttl: 3600,     // 1 hour
    }),
  },
});

(async () => {
  await apolloServer.start();

  app.use(
    "/graphql",
    expressMiddleware(apolloServer, {
      context: ({ req }) => {
        const auth = req.headers.authorization;
        console.log("🔐 AUTH HEADER:", auth);

        if (!auth) return { user: null };

        const token = auth.startsWith("Bearer ")
          ? auth.split(" ")[1]
          : auth;

        try {
          const decoded = jwt.verify(token, "SECRET_KEY");
          return { user: decoded.username };
        } catch {
          return { user: null };
        }
      },
    })
  );

  httpServer.listen(4000, () => {
    console.log("🚀 Server running at http://localhost:4000/graphql");
  });
})();
