const gql = require("graphql-tag");

module.exports = gql`
  type User {
    id: ID!
    name: String!
    username: String!
  }

  type Message {
    id: ID!
    from: String!
    to: String!
    content: String!
    createdAt: String!
  }

  type Query {
    users(limit: Int!, offset: Int!, search: String): [User!]!
    messages(withUser: String!): [Message!]!
  }

  type Mutation {
    register(name: String!, username: String!, password: String!): String
    login(username: String!, password: String!): String
    sendMessage(to: String!, content: String!): Message
  }

  type Subscription {
    messageReceived: Message
  }
`;
