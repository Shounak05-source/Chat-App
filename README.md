# convey — real-time chat app

A full-stack chat app built with React, Node.js, Socket.io, and MongoDB.

## Stack

| Layer    | Tech                          |
|----------|-------------------------------|
| Frontend | React + Vite                  |
| Backend  | Node.js + Express + Socket.io |
| Database | MongoDB + Mongoose            |
| Auth     | JWT (bcrypt passwords)        |

## Project structure

```
chat-app/
├── server/                  ← Node.js backend
│   ├── index.js             ← Express + Socket.io server
│   ├── models/
│   │   ├── User.js
│   │   └── Message.js
│   ├── routes/
│   │   └── auth.js          ← /api/auth/register, /login, /me
│   ├── middleware/
│   │   └── auth.js          ← JWT middleware
│   └── .env.example
└── client/                  ← React frontend
    ├── src/
    │   ├── App.jsx
    │   ├── index.css
    │   ├── context/
    │   │   ├── AuthContext.jsx   ← Auth state + API calls
    │   │   └── useSocket.js      ← Socket.io hook
    │   └── components/
    │       ├── AuthPage.jsx      ← Login / Register
    │       └── ChatPage.jsx      ← Main chat UI
    └── vite.config.js
```


### 1. Server

```bash
cd server
cp .env.example .env        # then edit JWT_SECRET and MONGO_URI
npm install
npm run dev                 # starts on http://localhost:3001
```

### 2. Client

```bash
cd client
npm install
npm run dev                 # starts on http://localhost:5173
```

Open http://localhost:5173, register an account, and start chatting.
Open a second browser tab or window to chat between two users.

---

## API routes

| Method | Path                  | Auth | Description        |
|--------|-----------------------|------|--------------------|
| POST   | /api/auth/register    | No   | Create account     |
| POST   | /api/auth/login       | No   | Sign in, get JWT   |
| GET    | /api/auth/me          | Yes  | Get current user   |

## Socket.io events

| Direction       | Event        | Payload                          |
|-----------------|--------------|----------------------------------|
| client → server | sendMessage  | `{ content: string }`            |
| server → client | newMessage   | `{ _id, content, senderName, createdAt }` |
| server → client | history      | `Message[]` (last 50)            |
| server → client | userJoined   | `{ username }`                   |
| server → client | userLeft     | `{ username }`                   |

## Next steps

- Add chat rooms / channels
- Add message read receipts
- Add file / image uploads (multer + S3)
- Deploy: Railway (server) + Vercel (client) + MongoDB Atlas
