# Security Best Practices

This document outlines the security measures implemented in this backend and best practices for maintaining a secure application.

## Table of Contents

- [Authentication & Authorization](#authentication--authorization)
- [Input Validation & Sanitization](#input-validation--sanitization)
- [Rate Limiting & DDoS Protection](#rate-limiting--ddos-protection)
- [Data Protection](#data-protection)
- [File Upload Security](#file-upload-security)
- [CORS & Headers](#cors--headers)
- [Production Security Checklist](#production-security-checklist)
- [Security Incident Response](#security-incident-response)

---

## Authentication & Authorization

### JWT Token Security

**Implemented:**
- ✅ Strong secret validation (minimum 32 characters)
- ✅ Token expiration (1 hour for access, 7 days for refresh)
- ✅ Refresh token rotation
- ✅ Token invalidation on logout
- ✅ Database storage of refresh tokens

**Best Practices:**

1. **Generate Strong Secrets:**
```bash
# Use cryptographically secure random secrets
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

2. **Rotate Secrets Regularly:**
   - Access tokens: No rotation needed (short-lived)
   - Refresh tokens: Rotated on each use
   - JWT secrets: Rotate annually or after security incident

3. **Never Log Tokens:**
```typescript
// ❌ BAD
console.log('User token:', token);

// ✅ GOOD
console.log('User authenticated:', userId);
```

4. **Secure Token Storage (Client-side):**
   - Use HttpOnly cookies (recommended)
   - Or secure storage APIs on mobile
   - Never store in localStorage (XSS risk)

### Role-Based Access Control (RBAC)

**Implemented Roles:**
- `user` - Regular users
- `moderator` - Can manage content
- `admin` - Full system access

**Middleware:**
```typescript
// Require admin role
app.use('/admin', authenticate, requireAdmin);

// Require moderator or admin
app.use('/moderate', authenticate, requireModerator);
```

**Best Practices:**
- Apply least privilege principle
- Regularly audit user roles
- Log all admin/moderator actions
- Implement role change notifications

### Account Security

**Implemented:**
- ✅ SMS-based verification
- ✅ Account deactivation capability
- ✅ Rate limiting on auth endpoints
- ✅ Active status checks

**Recommendations:**

1. **Two-Factor Authentication (Future Enhancement):**
```typescript
// Implement 2FA using TOTP
// Libraries: speakeasy, otplib
```

2. **Password Policies (If adding passwords):**
   - Minimum 8 characters
   - Require mix of characters
   - Use bcrypt with salt rounds ≥ 10
   - Implement password reset with token expiry

3. **Account Lockout (Enhanced):**
   - Currently handled via rate limiting
   - Consider temporary account suspension after X failed attempts

---

## Input Validation & Sanitization

### Input Validation

**Implemented with Zod:**
```typescript
// Phone number validation
phone: z.string()
    .regex(/^(\+90|0)?5\d{9}$/)
    .transform(/* normalize */)

// Content validation
content: z.string()
    .min(1)
    .max(1000)
    .trim()
```

**Best Practices:**

1. **Validate All Input:**
   - Query parameters
   - Request body
   - URL parameters
   - Headers (when used for data)

2. **Use Type-Safe Schemas:**
```typescript
// ✅ GOOD - Type-safe validation
const schema = z.object({
    email: z.string().email(),
    age: z.number().positive()
});

// ❌ BAD - Manual validation
if (typeof data.email === 'string') { ... }
```

3. **Fail Fast:**
```typescript
// Return 400 immediately on validation failure
// Don't proceed with invalid data
```

### Input Sanitization

**Implemented:**
```typescript
// Automatic XSS prevention
sanitizeInput(req, res, next);

// HTML entity encoding
'<script>' → '&lt;script&gt;'
```

**Best Practices:**

1. **Defense in Depth:**
```typescript
// Sanitize input
→ Validate input
→ Encode output
→ Use Content Security Policy
```

2. **Context-Aware Encoding:**
```typescript
// HTML context
htmlEncode(userInput)

// JavaScript context
jsEncode(userInput)

// URL context
encodeURIComponent(userInput)
```

3. **Never Trust User Input:**
```typescript
// ❌ BAD
eval(req.body.code);
exec(req.body.command);

// ✅ GOOD
// Never execute user input
// Use safe alternatives
```

---

## Rate Limiting & DDoS Protection

### Rate Limiting Configuration

**Current Limits:**
```typescript
SMS: 3 requests/hour
Auth: 5 requests/15 minutes
Comments: 20 requests/hour
Likes: 100 requests/hour
Uploads: 10 requests/hour
General API: 100 requests/15 minutes
```

**Best Practices:**

1. **Adjust Based on Traffic:**
```typescript
// Monitor and adjust limits
// Too strict = poor UX
// Too loose = security risk
```

2. **Different Limits per Role:**
```typescript
// Example: Higher limits for admins
const limit = user.role === 'admin' ? 1000 : 100;
```

3. **Use Redis for Distributed Rate Limiting:**
```typescript
// For multi-server setups
import RedisStore from 'rate-limit-redis';

const limiter = rateLimit({
    store: new RedisStore({
        client: redisClient
    })
});
```

### DDoS Protection

**Application Level:**
- Rate limiting (implemented)
- Request size limits (implemented)
- Timeout configuration

**Infrastructure Level (Recommended):**
- Use CDN (Cloudflare, AWS CloudFront)
- Web Application Firewall (WAF)
- Load balancer with DDoS protection
- Automatic scaling

---

## Data Protection

### Sensitive Data Handling

**Best Practices:**

1. **Never Log Sensitive Data:**
```typescript
// ❌ BAD
console.log('User data:', user);
console.log('SMS code:', code);

// ✅ GOOD
console.log('User authenticated:', user.id);
console.log('SMS sent to:', phone.slice(-4));
```

2. **Encrypt Sensitive Data:**
```typescript
// For storing sensitive data
import crypto from 'crypto';

const algorithm = 'aes-256-gcm';
const key = crypto.scryptSync(process.env.ENCRYPTION_KEY, 'salt', 32);
```

3. **Secure Data Transmission:**
   - Always use HTTPS in production
   - No sensitive data in URLs
   - Use secure WebSocket (WSS) for real-time

### Database Security

**Implemented:**
- ✅ Parameterized queries (Prisma prevents SQL injection)
- ✅ Connection string in environment variables
- ✅ Cascade deletes configured

**Best Practices:**

1. **Database Access Control:**
```sql
-- Create app-specific user
CREATE USER oltu_app WITH PASSWORD 'strong-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO oltu_app;

-- Don't use postgres superuser in production
```

2. **Database Encryption:**
   - Enable encryption at rest
   - Use SSL/TLS for connections
   - Encrypt backups

3. **Regular Backups:**
```bash
# Automated daily backups
pg_dump oltu_belediyesi > backup_$(date +%Y%m%d).sql

# Keep backups for 30 days
# Test restore procedure regularly
```

### Privacy & GDPR Compliance

**Recommendations:**

1. **Data Minimization:**
   - Only collect necessary data
   - Phone number is minimal for authentication
   - Profile photo is optional

2. **Right to be Forgotten:**
```typescript
// Implement user account deletion
// Delete all associated data
await prisma.user.delete({
    where: { id: userId }
    // Cascade deletes handle related data
});
```

3. **Data Export:**
```typescript
// Provide user data export
const userData = await prisma.user.findUnique({
    where: { id: userId },
    include: {
        posts: true,
        comments: true,
        // ... all related data
    }
});
```

---

## File Upload Security

### Implemented Protections

**File Validation:**
```typescript
// MIME type validation
const ALLOWED_TYPES = [
    'image/jpeg', 'image/png', 'image/webp',
    'video/mp4', 'video/quicktime'
];

// File size limits
MAX_FILE_SIZE = 5MB
MAX_FILES = 10
```

**Secure Storage:**
```typescript
// Random filenames prevent attacks
filename: crypto.randomBytes(16).toString('hex')

// Separate directories by type
uploads/images/
uploads/videos/
uploads/profiles/
```

### Best Practices

1. **Virus Scanning:**
```typescript
// Use ClamAV or similar
import clamscan from 'clamscan';

const scanner = await new clamscan().init();
const { isInfected } = await scanner.scanFile(filePath);
```

2. **Image Processing:**
```typescript
// Strip EXIF data
// Resize images
// Re-encode to remove potential exploits
import sharp from 'sharp';

await sharp(inputPath)
    .resize(1920, 1080, { fit: 'inside' })
    .jpeg({ quality: 80 })
    .toFile(outputPath);
```

3. **Content Type Verification:**
```typescript
// Don't trust client MIME type
// Verify actual file content
import fileType from 'file-type';

const type = await fileType.fromFile(filePath);
if (!ALLOWED_TYPES.includes(type.mime)) {
    throw new Error('Invalid file type');
}
```

4. **Separate Domain for Uploads:**
```typescript
// Serve uploads from different domain
// Prevents cookie theft via uploaded HTML
// uploads.yourdomain.com vs. api.yourdomain.com
```

---

## CORS & Headers

### CORS Configuration

**Implemented:**
```typescript
// Whitelist-based CORS
const allowedOrigins = process.env.CORS_ORIGINS.split(',');

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('CORS violation'));
        }
    },
    credentials: true
}));
```

**Best Practices:**

1. **Strict Origin Validation:**
```typescript
// ❌ BAD
origin: '*'

// ✅ GOOD
origin: ['https://yourdomain.com']
```

2. **Credentials Handling:**
```typescript
// Only allow credentials with specific origins
credentials: true  // Requires specific origin, not *
```

### Security Headers

**Implemented with Helmet:**
```typescript
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));
```

**Additional Recommended Headers:**

1. **Content Security Policy:**
```typescript
helmet.contentSecurityPolicy({
    directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
    }
});
```

2. **HTTP Strict Transport Security:**
```typescript
helmet.hsts({
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
});
```

3. **X-Frame-Options:**
```typescript
// Prevent clickjacking
helmet.frameguard({ action: 'deny' });
```

---

## Production Security Checklist

### Pre-Deployment

- [ ] Change all default secrets
- [ ] JWT secrets ≥ 32 characters
- [ ] Different JWT access and refresh secrets
- [ ] Secure DATABASE_URL
- [ ] Configure proper CORS origins
- [ ] Set NODE_ENV=production
- [ ] Enable HTTPS/SSL
- [ ] Configure SMS provider
- [ ] Set up error monitoring (no stack traces to client)
- [ ] Review all environment variables
- [ ] Remove development tools from production
- [ ] Audit npm dependencies (`npm audit`)
- [ ] Update all dependencies
- [ ] Test all endpoints
- [ ] Load test critical endpoints

### Infrastructure

- [ ] Use HTTPS everywhere
- [ ] Set up WAF (Web Application Firewall)
- [ ] Configure firewall rules
- [ ] Implement DDoS protection
- [ ] Use CDN for static assets
- [ ] Set up load balancing
- [ ] Database connection pooling
- [ ] Database replication
- [ ] Automated backups
- [ ] Backup restoration testing
- [ ] Monitoring and alerting
- [ ] Log aggregation
- [ ] Intrusion detection system

### Access Control

- [ ] Principle of least privilege
- [ ] Separate production/development databases
- [ ] Rotate credentials regularly
- [ ] Use SSH keys (no passwords)
- [ ] Multi-factor authentication for admins
- [ ] Audit logging for admin actions
- [ ] Regular access reviews
- [ ] Secure credential storage (e.g., AWS Secrets Manager)

### Monitoring

- [ ] Error tracking (Sentry)
- [ ] Performance monitoring
- [ ] Security event logging
- [ ] Failed login attempt monitoring
- [ ] Rate limit violation tracking
- [ ] Database query monitoring
- [ ] Disk space monitoring
- [ ] CPU/Memory monitoring
- [ ] Uptime monitoring
- [ ] SSL certificate expiry monitoring

---

## Security Incident Response

### Preparation

1. **Incident Response Plan:**
   - Define roles and responsibilities
   - Establish communication channels
   - Document escalation procedures
   - Maintain emergency contacts

2. **Monitoring & Detection:**
   - Set up security alerts
   - Monitor error rates
   - Track authentication failures
   - Audit admin actions

### Response Procedure

1. **Identification:**
   ```
   → Detect security incident
   → Document initial findings
   → Assess severity
   → Notify team
   ```

2. **Containment:**
   ```
   → Isolate affected systems
   → Revoke compromised credentials
   → Block malicious IPs
   → Disable affected features
   ```

3. **Eradication:**
   ```
   → Identify root cause
   → Remove malicious code
   → Patch vulnerabilities
   → Update dependencies
   ```

4. **Recovery:**
   ```
   → Restore from clean backup
   → Verify system integrity
   → Rotate all secrets
   → Monitor for re-infection
   ```

5. **Post-Incident:**
   ```
   → Document incident
   → Analyze root cause
   → Update security measures
   → Train team
   → Notify affected users (if required)
   ```

### Common Incidents

**Suspected Data Breach:**
```bash
# Immediate actions
1. Rotate all JWT secrets
2. Invalidate all refresh tokens
3. Force re-authentication
4. Audit database access logs
5. Check for data exfiltration
```

**Brute Force Attack:**
```bash
# Immediate actions
1. Review rate limiting settings
2. Block attacking IPs at firewall
3. Increase rate limits strictness
4. Enable CAPTCHA if needed
5. Notify affected users
```

**SQL Injection Attempt:**
```bash
# Immediate actions
1. Review database logs
2. Check if Prisma queries were bypassed
3. Audit all raw SQL queries
4. Verify parameterization
5. Update WAF rules
```

---

## Security Resources

### Keep Updated

- OWASP Top 10: https://owasp.org/www-project-top-ten/
- Node.js Security Best Practices: https://nodejs.org/en/docs/guides/security/
- Express Security: https://expressjs.com/en/advanced/best-practice-security.html
- npm Security Advisories: https://www.npmjs.com/advisories

### Security Tools

```bash
# Dependency scanning
npm audit
npm audit fix

# Code scanning
npm install -g eslint-plugin-security
eslint --ext .ts,.js src/

# Secret scanning
npm install -g detect-secrets
detect-secrets scan

# License compliance
npm install -g license-checker
license-checker
```

### Regular Security Tasks

**Daily:**
- Monitor security alerts
- Review error logs
- Check authentication failures

**Weekly:**
- Review access logs
- Check rate limit violations
- Audit admin actions

**Monthly:**
- Update dependencies
- Review user roles
- Test backup restoration
- Security audit

**Quarterly:**
- Penetration testing
- Security training
- Incident response drill
- Policy review

**Annually:**
- Comprehensive security audit
- Rotate long-term secrets
- Review and update security policies
- Third-party security assessment

---

## Contact

For security issues, please email: security@yourdomain.com

**Do not publicly disclose security vulnerabilities.**

Follow responsible disclosure:
1. Email security team
2. Allow 90 days for fix
3. Coordinate public disclosure

---

## Security Philosophy

> "Security is not a product, but a process." - Bruce Schneier

Remember:
- Security is everyone's responsibility
- Defense in depth (multiple layers)
- Fail securely (fail closed, not open)
- Keep it simple (complexity is the enemy of security)
- Assume breach (plan for when, not if)
- Trust nothing, verify everything (zero trust)
