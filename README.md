# Secure Authentication Service

Complete authentication platform with a React frontend and Node.js backend. The system covers registration, email verification, login, MFA, token management, OAuth, password reset, session management, audit logging, and security controls.

## 1. Architecture Overview

The project is organized as a monorepo with three main pieces:

- `backend/` - Express.js API that owns authentication, authorization, token issuance, audit logging, and security enforcement.
- `frontend/` - Next.js application that provides the user-facing authentication and account management screens.
- `docker-compose.yml` - Local infrastructure for PostgreSQL and Redis.

### Request Flow

1. The user interacts with the Next.js frontend.
2. The frontend calls the backend API over HTTPS.
3. The backend validates input, enforces security checks, and persists state in PostgreSQL.
4. Redis is used for token blacklisting, temporary state, and rate-limiting support.
5. Email notifications are sent through SendGrid.

## 2. Technology Stack

### Backend

- Node.js
- Express.js
- PostgreSQL
- Redis
- bcryptjs for password hashing
- jsonwebtoken for signed tokens
- speakeasy for TOTP MFA
- SendGrid for email delivery
- zod for input validation

### Frontend

- Next.js App Router
- React
- HTTPOnly cookie-based refresh token flow
- In-memory access token state

### External Services

- SendGrid free tier for verification and reset emails
- Google OAuth 2.0 for social sign-in
- HaveIBeenPwned password breach API
- Docker-hosted PostgreSQL and Redis for local development

## 3. Backend Architecture

### Core Modules

- `src/app.js` - Express app composition, middleware, and route mounting.
- `src/index.js` - Startup entrypoint and schema initialization.
- `src/config/` - Environment, PostgreSQL, Redis, and schema bootstrapping.
- `src/controllers/authController.js` - Auth business logic.
- `src/routes/authRoutes.js` - Auth route definitions.
- `src/middleware/` - JWT auth, validation, and rate limiting.
- `src/services/` - Email, MFA, and audit logging services.
- `src/utils/` - Token, crypto, password, and request metadata helpers.

### Data Stores

#### PostgreSQL

Stores durable application state:

- Users
- Email verification tokens
- Password reset tokens
- Refresh tokens
- MFA settings
- Sessions/devices
- Audit logs

#### Redis

Used for ephemeral security state:

- Access token blacklist entries
- OAuth state values
- MFA setup temporary state
- Future rate-limiter persistence and cleanup jobs

## 4. Authentication Flows

### Registration

1. Client submits email and password.
2. Backend validates email format and password strength.
3. Password breach check is performed using HaveIBeenPwned.
4. Duplicate account check is performed.
5. Password is hashed with bcrypt.
6. User is created in an unverified state.
7. Email verification token is generated with a 10-minute TTL.
8. Verification email is sent.

### Email Verification

1. User clicks the verification link.
2. Backend validates token existence, expiry, and one-time use.
3. Account is promoted to verified.
4. Verification token is invalidated immediately.

### Login

1. Client submits credentials.
2. Backend applies rate limiting and account lockout checks.
3. Password is compared against the stored bcrypt hash.
4. If MFA is enabled, login stops at an MFA challenge.
5. If successful, backend issues an access token and refresh token.
6. Login event is stored with IP, device, user-agent, and timestamp.

### MFA

Supported methods:

- TOTP for authenticator apps
- Backup codes

Design choice:

- MFA secrets are encrypted before storage.

### Token Management

- Access token: short-lived JWT, 10 minutes, includes userId, roles, sessionId.
- Refresh token: long-lived opaque token, stored hashed in PostgreSQL, delivered in an HTTPOnly cookie.
- Rotation: every refresh invalidates the previous token.
- Reuse detection: replay of a rotated token forces a full logout.
- Blacklist: invalidated access tokens are stored in Redis until expiry.

### OAuth

Google OAuth 2.0 is implemented with the authorization code flow.

Behavior:

- Validates callback state value.
- Links to an existing account if the email already exists.
- Creates an OAuth-only account if no local account exists.
- Does not store a local password for OAuth-only users.

### Password Reset

1. User requests a reset link.
2. Backend generates a signed reset token with a 10-minute TTL.
3. Token is stored as a hash in PostgreSQL.
4. User submits a new password through the reset form.
5. Backend validates token and password policy.
6. Password is rehashed.
7. All active sessions and refresh tokens are revoked.
8. User receives a confirmation email.

### Logout

1. Current refresh token is revoked.
2. Current access token is blacklisted in Redis.
3. HTTPOnly refresh cookie is cleared.

## 5. Security Layers

### Input and Account Protection

- Strong validation for registration, login, reset, and MFA inputs.
- Progressive login lockout after repeated failures.
- Temporary account lockouts for brute-force mitigation.
- Password breach checks before account creation.

### Session and Token Security

- HTTPOnly cookie for refresh token protection.
- Short-lived access JWTs.
- Token rotation on refresh.
- Replay detection for reused refresh tokens.
- Redis blacklist for revoked access tokens.

### Suspicious Login Detection

- Tracks IP, user-agent, device name, country, and city.
- Flags unusual login context.
- Sends email alert for suspicious logins.

### Session Management

- User can view active sessions/devices.
- User can revoke specific sessions.
- Active session limits are enforced.

### Audit Logging

Authentication events are written to the audit log, including:

- Registration
- Email verification
- Login success and failure
- MFA enablement and challenge events
- Token rotation and reuse detection
- Password reset and logout
- Session revocation

## 6. Frontend Architecture

### Frontend Modules

- `app/layout.js` - Global layout and providers.
- `app/page.js` - Main dashboard/entry screen.
- `app/register/page.js` - Registration UI.
- `app/login/page.js` - Login UI and Google OAuth entry.
- `app/verify-email/page.js` - Email verification handler.
- `app/mfa/page.js` - MFA challenge screen.
- `app/forgot-password/page.js` - Password reset request form.
- `app/reset-password/page.js` - Password reset form.
- `app/sessions/page.js` - Session and device management.
- `app/oauth/success/page.js` - OAuth completion screen.
- `components/AuthProvider.js` - In-memory auth state and refresh/logout helpers.
- `lib/api.js` - API wrapper with cookie support.

### Frontend Security Model

- Access token is kept in memory, not localStorage.
- Refresh token is handled by the backend in an HTTPOnly cookie.
- Frontend performs automatic refresh when needed.
- Protected features call the API with the current access token.

## 7. Environment Variables

### Backend

- `PORT`
- `NODE_ENV`
- `APP_BASE_URL`
- `FRONTEND_BASE_URL`
- `DATABASE_URL`
- `REDIS_URL`
- `JWT_ACCESS_SECRET`
- `JWT_VERIFY_SECRET`
- `JWT_RESET_SECRET`
- `TOKEN_ENCRYPTION_KEY`
- `SENDGRID_API_KEY`
- `EMAIL_FROM`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_CALLBACK_URL`

### Frontend

- `NEXT_PUBLIC_API_BASE_URL`

## 8. Local Development Setup

1. Create backend and frontend env files from their `.env.example` templates.
2. Start PostgreSQL and Redis with Docker Compose.
3. Run the backend API.
4. Run the Next.js frontend.

### Typical Commands

Backend:

```bash
cd backend
npm run dev
```

Frontend:

```bash
cd frontend
npm run dev
```

Infrastructure:

```bash
docker compose up -d
```

## 9. Deployment Model

- Frontend: Vercel free tier.
- Backend: Render or Railway free tier.
- Database: managed PostgreSQL or self-hosted depending on stage.
- Cache: Redis Cloud or self-hosted Redis.

## 10. Current Status

The repository now contains a functional starter implementation for the main auth flows. Remaining hardening work includes:

- Redis-backed persistent rate limiting
- Full RBAC permission matrices
- Background cleanup jobs for expired tokens and blacklists
- Additional hardening for production OAuth and session replay analytics
