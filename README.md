# CodeAlpha Social — Mini Social Media App

A simple full-stack social media platform built for the CodeAlpha Full Stack Development internship (Task 2).

## Features
- **User profiles** — display name, bio, post count, followers and following, edit profile
- **Posts & comments** — create posts (280 chars), like/unlike, comment, delete your own content
- **Like / follow system** — like posts, follow/unfollow users, personalised feed
- **Authentication** — signup and login with bcrypt-hashed passwords and sessions

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Node.js with Express.js
- **Database:** JSON file storage (`data/db.json`) — easy to swap for MongoDB or SQLite

## Getting Started

```bash
npm install
npm start
```

Then open http://localhost:3000 in your browser.

## Project Structure
```
codealpha-social/
├── server.js          # Express server and REST API
├── package.json
├── data/
│   └── db.json        # Created automatically on first run
└── public/
    ├── index.html     # App shell
    ├── style.css      # Dark, gradient-styled UI
    └── app.js         # Frontend logic
```

## API Overview
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/signup | Create account |
| POST | /api/login | Log in |
| POST | /api/logout | Log out |
| GET | /api/me | Current user |
| GET | /api/feed | Posts from you and people you follow |
| POST | /api/posts | Create post |
| DELETE | /api/posts/:id | Delete own post |
| POST | /api/posts/:id/like | Toggle like |
| POST | /api/posts/:id/comments | Add comment |
| DELETE | /api/comments/:id | Delete own comment |
| GET | /api/users/:username | Profile and posts |
| PUT | /api/profile | Update profile |
| POST | /api/users/:username/follow | Toggle follow |

## Submission
Repository name: `CodeAlpha_SocialMedia`
