# Launchpad 2.0 Backend

Node.js/Express REST API backend for the **Launchpad 2.0** platform — a 30-day cohort collaboration and opportunity marketplace.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 18+ (ESM) |
| Framework | Express 4 |
| Database | MongoDB + Mongoose |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| Validation | express-validator |
| File Uploads | multer |
| Security | helmet, cors, express-rate-limit |
| Logging | morgan |

---

## Folder Structure

```
launchpad-backend-2.0/
├── src/
│   ├── config/
│   │   └── db.js                  # MongoDB connection
│   ├── models/
│   │   ├── User.js                # User schema (founders, builders, angels)
│   │   ├── Opportunity.js         # Job/micro-sprint schema + applicants
│   │   ├── Post.js                # Community feed post + comments
│   │   └── Conversation.js        # DM conversation + messages
│   ├── middleware/
│   │   ├── auth.js                # JWT protect / optionalAuth
│   │   ├── errorHandler.js        # asyncHandler + global error handler
│   │   ├── upload.js              # multer resume upload config
│   │   └── validate.js            # express-validator result checker
│   ├── controllers/
│   │   ├── authController.js      # register, login, getMe, signOut
│   │   ├── opportunityController.js # CRUD + apply + applicant status
│   │   ├── communityController.js # posts CRUD + like + comments
│   │   ├── messageController.js   # conversations + send message
│   │   └── userController.js      # profile + people directory + notifications
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── opportunityRoutes.js
│   │   ├── communityRoutes.js
│   │   ├── messageRoutes.js
│   │   └── userRoutes.js
│   ├── server.js                  # App entry point
│   └── seed.js                    # DB seeder with frontend mock data
├── uploads/                       # Resume file storage
├── .env.example
└── package.json
```

---

## Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env — set MONGO_URI and JWT_SECRET
```

### 3. Seed the Database (Optional)
```bash
npm run seed
```
> Seeds users, opportunities, posts and conversations matching the frontend mock data exactly.

### 4. Start Development Server
```bash
npm run dev
```
Server starts at **http://localhost:5000**

---

## API Reference

### Auth — `/api/auth`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/register` | — | Register new user |
| POST | `/login` | — | Login + get JWT token |
| GET | `/me` | ✅ | Get logged-in user profile |
| POST | `/signout` | ✅ | Sign out (client clears token) |

### Opportunities — `/api/opportunities`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/` | Optional | List all opportunities (supports `?category=&search=`) |
| GET | `/:id` | Optional | Get single opportunity with applicants |
| POST | `/` | ✅ | Post new job / micro-sprint |
| PUT | `/:id` | ✅ | Update opportunity |
| PATCH | `/:id/archive` | ✅ | Toggle archive status |
| DELETE | `/:id` | ✅ | Soft-delete opportunity |
| POST | `/:id/apply` | ✅ | Submit application (multipart — includes resume upload) |
| PATCH | `/:id/applicants/:appId/status` | ✅ | Shortlist / review applicant |

### Community — `/api/community`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/` | Optional | Get posts (supports `?type=collaborations|learnings|proofs`) |
| GET | `/:id` | Optional | Get single post |
| POST | `/` | ✅ | Create new post |
| DELETE | `/:id` | ✅ | Delete post |
| PATCH | `/:id/like` | ✅ | Toggle like |
| POST | `/:id/comments` | ✅ | Add comment |
| DELETE | `/:id/comments/:commentId` | ✅ | Delete comment |

### Messages — `/api/messages`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/` | ✅ | Get all conversations (inbox) |
| POST | `/` | ✅ | Start or get existing conversation |
| GET | `/:conversationId` | ✅ | Get full conversation + messages |
| POST | `/:conversationId/send` | ✅ | Send message |
| DELETE | `/:conversationId` | ✅ | Archive conversation |

### Users — `/api/users`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/` | — | People directory (supports `?search=&skills=`) |
| GET | `/:id` | — | Get user public profile |
| PUT | `/me` | ✅ | Update own profile |
| PATCH | `/me/password` | ✅ | Change password |
| GET | `/me/notifications` | ✅ | Get notifications |
| PATCH | `/me/notifications/read-all` | ✅ | Mark all notifications read |

---

## Connecting to the Frontend

Add the following to your Vite frontend `.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

Then in your fetch calls:
```js
const res = await fetch(`${import.meta.env.VITE_API_URL}/opportunities`);
```

For authenticated requests, include the JWT token:
```js
fetch(`${import.meta.env.VITE_API_URL}/opportunities`, {
  headers: { Authorization: `Bearer ${token}` }
});
```

---

## Health Check

```
GET http://localhost:5000/api/health
```
