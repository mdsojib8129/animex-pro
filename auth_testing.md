# AnimeX Pro Auth Testing Playbook

Custom email/password JWT authentication. Backend exposes Bearer-token auth for mobile clients plus httpOnly cookie fallback.

## Credentials
See `/app/memory/test_credentials.md` for admin/test credentials.

## Step 1: MongoDB Verification
```
mongosh
use animex_pro
db.users.find({role: "admin"}).pretty()
db.users.findOne({role: "admin"}, {password_hash: 1})
```
Verify: bcrypt hash starts with `$2b$`, indexes exist on users.email (unique), login_attempts.identifier, password_reset_tokens.expires_at (TTL).

## Step 2: API Testing (Bearer flow - used by mobile)
```
# Register (returns access_token + user)
curl -X POST http://localhost:8001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"testpass123","name":"Test User"}'

# Login
curl -X POST http://localhost:8001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@animex.pro","password":"admin123"}'

# Me (Bearer)
curl http://localhost:8001/api/auth/me -H "Authorization: Bearer <access_token>"
```

## Endpoint paths
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/logout
- GET  /api/auth/me
- POST /api/auth/refresh
