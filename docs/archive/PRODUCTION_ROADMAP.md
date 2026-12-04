# Production Roadmap - Oltu Belediyesi App

## The Right Order: What to Do When

You're asking the **perfect question**! Here's the proper sequence:

---

## Phase Overview

```
Phase 1: Development & Testing (Week 1-2)
├─ Fix backend issues
├─ Test locally with Docker
├─ Complete mobile app
└─ Internal testing

Phase 2: Staging Deployment (Week 2-3)
├─ Get cheap VPS for testing
├─ Deploy backend to staging
├─ Test mobile app with real server
└─ Fix integration issues

Phase 3: Production Preparation (Week 3-4)
├─ Get production server
├─ Setup SSL, monitoring, backups
├─ Prepare app store listings
└─ Final testing

Phase 4: Launch (Week 4)
├─ Deploy to production
├─ Submit to app stores
├─ Soft launch (limited users)
└─ Monitor and fix issues

Phase 5: Scale (Ongoing)
├─ Monitor performance
├─ Scale infrastructure as needed
└─ Add features
```

---

# Detailed Phase-by-Phase Plan

## **PHASE 1: Development & Testing** (Week 1-2)
**Cost: $0** | **Don't get droplet yet!**

### What You Need:
- ✅ Your local computer
- ✅ Docker Desktop installed
- ✅ Mobile development environment

### Tasks:

#### Backend (Days 1-3):
```bash
# 1. Implement critical fixes
cd oltu-belediyesi-backend

# 2. Review and implement optimizations
# - Connection pooling (src/lib/prisma.optimized.ts)
# - Caching layer (src/lib/cache.ts)
# - Optimized routes (src/routes/*.optimized.ts)

# 3. Test locally with Docker
docker compose up

# 4. Run tests
npm test

# 5. Test API endpoints
curl http://localhost:3001/health
curl http://localhost:3001/v1/posts

# 6. Load test locally
npm install -g autocannon
autocannon -c 50 -d 30 http://localhost:3001/v1/posts
```

#### Mobile App (Days 4-7):
```bash
cd ../oltu-belediyesi-mobile

# 1. Complete any remaining features
# 2. Point to local backend
#    Update API_URL to: http://localhost:3001

# 3. Test all features:
#    - Authentication
#    - Post listing
#    - Comments
#    - Notifications
#    - Profile

# 4. Fix bugs

# 5. Test on both iOS and Android
```

#### Testing Checklist:
- [ ] User can register/login
- [ ] Posts load correctly
- [ ] Can comment on posts
- [ ] Likes work
- [ ] Notifications arrive
- [ ] Profile updates work
- [ ] Images upload successfully
- [ ] App handles no internet gracefully
- [ ] No crashes during testing

**Deliverable:** Working app + backend on localhost
**Don't get server yet - you're not ready!**

---

## **PHASE 2: Staging Environment** (Week 2-3)
**Cost: ~$15-20** | **NOW get a cheap droplet**

### Why Staging Server?

You need to test:
- Backend on real server (not localhost)
- Mobile app connecting over internet
- SSL certificates
- SMS integration (Netgsm)
- Real-world performance
- Server deployment process

### Get Your First Server:

**Option A: Hetzner CPX11 (Cheapest for testing)**
```
Server: CPX11
├─ 2 vCPU, 2GB RAM, 40GB SSD
├─ Cost: €4/month (~$5/month) ⭐
├─ Purpose: Staging/testing only
└─ Location: Helsinki

Register at: https://console.hetzner.cloud
```

**Option B: DigitalOcean $12 Droplet**
```
Server: Basic Droplet
├─ 2 vCPU, 2GB RAM, 50GB SSD
├─ Cost: $12/month
└─ Use $200 free credit if new account
```

### Server Setup (1-2 hours):

```bash
# 1. SSH into server
ssh root@YOUR_SERVER_IP

# 2. Initial setup
apt update && apt upgrade -y
apt install docker.io docker-compose git -y

# 3. Create app user
useradd -m -s /bin/bash oltu
usermod -aG docker oltu
su - oltu

# 4. Upload your code
# Option A: Git
git clone https://github.com/your-org/oltu-belediyesi-backend.git
cd oltu-belediyesi-backend

# Option B: SCP from local
# On your local machine:
scp -r oltu-belediyesi-backend oltu@YOUR_SERVER_IP:/home/oltu/

# 5. Configure environment
cp .env.example .env
nano .env

# Set staging values:
# NODE_ENV=staging
# DATABASE_URL=postgresql://...
# JWT_SECRET=staging-secret-change-for-production
# SMS_PROVIDER=mock  # Use mock for now, test Netgsm later

# 6. Start services
docker compose up -d

# 7. Check status
docker compose ps
docker compose logs -f

# 8. Test API
curl http://YOUR_SERVER_IP:3001/health
```

### Point Mobile App to Staging:

```typescript
// In your mobile app config
const API_URL = __DEV__
  ? 'http://localhost:3001'  // Development
  : 'http://YOUR_SERVER_IP:3001';  // Staging

// Or use environment variables
const API_URL = process.env.API_URL || 'http://YOUR_SERVER_IP:3001';
```

### Test Everything Again:

- [ ] Mobile app connects to staging server
- [ ] All features work over internet
- [ ] Performance is acceptable
- [ ] No timeouts or errors
- [ ] Images upload successfully
- [ ] Test with 5-10 beta users

### Test SMS Integration:

```bash
# Update .env on staging
SMS_PROVIDER=netgsm
NETGSM_USERNAME=your_username
NETGSM_PASSWORD=your_password
NETGSM_HEADER=your_header

# Restart
docker compose restart

# Test SMS
# Try logging in from mobile app - should receive real SMS
```

**Deliverable:** Mobile app working with staging server
**Timeline:** 3-5 days

---

## **PHASE 3: Production Preparation** (Week 3-4)
**Cost: ~$60/month** | **Get production server**

### Get Production Server:

**Option A: Hetzner CPX31 (Recommended)**
```
Server: CPX31
├─ 4 vCPU, 8GB RAM, 160GB SSD
├─ Cost: €13/month (~$15/month)
├─ Purpose: Production (500-800 users)
└─ Location: Helsinki or Nuremberg

+ SMS: $45/month (Netgsm)
= TOTAL: $60/month
```

**Option B: DigitalOcean 8GB Droplet**
```
├─ 4 vCPU, 8GB RAM, 160GB SSD
├─ Cost: $48/month
└─ Easier but more expensive
```

### Production Deployment:

```bash
# 1. SSH to production server
ssh root@PRODUCTION_IP

# 2. Same setup as staging
apt update && apt upgrade -y
apt install docker.io docker-compose git certbot -y

# 3. Clone/upload code
git clone https://github.com/your-org/oltu-belediyesi-backend.git
cd oltu-belediyesi-backend

# 4. Configure production environment
cp .env.production.example .env.production
nano .env.production

# CRITICAL: Set strong secrets!
# Generate with: openssl rand -base64 32

# Required:
NODE_ENV=production
DATABASE_URL=postgresql://postgres:STRONG_PASSWORD@db:5432/oltu_belediyesi
JWT_SECRET=<64-character-random-string>
JWT_REFRESH_SECRET=<64-character-random-string>
SMS_PROVIDER=netgsm
NETGSM_USERNAME=<your-netgsm-username>
NETGSM_PASSWORD=<your-netgsm-password>
NETGSM_HEADER=<your-sms-header>

# 5. Deploy with production config
docker compose -f docker-compose.production.yml up -d

# 6. Run database migrations
docker compose exec api-1 npm run db:generate
docker compose exec api-1 npm run db:push

# 7. Create admin user (via Prisma Studio or SQL)
docker compose exec db psql -U postgres -d oltu_belediyesi
# UPDATE users SET role='admin' WHERE phone='YOUR_PHONE';

# 8. Test
curl http://PRODUCTION_IP/health
```

### Setup SSL Certificate (HTTPS):

```bash
# 1. Point your domain to server
# In your DNS settings (e.g., Cloudflare):
# A record: api.oltu.gov.tr -> PRODUCTION_IP

# 2. Get Let's Encrypt certificate
certbot certonly --standalone -d api.oltu.gov.tr

# 3. Copy certificates to nginx
mkdir -p nginx/ssl
cp /etc/letsencrypt/live/api.oltu.gov.tr/fullchain.pem nginx/ssl/
cp /etc/letsencrypt/live/api.oltu.gov.tr/privkey.pem nginx/ssl/

# 4. Update nginx config to enable HTTPS
nano nginx/nginx.conf
# Uncomment the HTTPS server block

# 5. Restart nginx
docker compose -f docker-compose.production.yml restart nginx

# 6. Test HTTPS
curl https://api.oltu.gov.tr/health

# 7. Setup auto-renewal
crontab -e
# Add: 0 2 * * * certbot renew --quiet && docker compose -f /home/oltu/app/docker-compose.production.yml restart nginx
```

### Setup Monitoring:

```bash
# 1. Install basic monitoring
apt install htop iotop nethogs -y

# 2. Setup automated backups
crontab -e
# Add daily backup at 3 AM:
# 0 3 * * * cd /home/oltu/oltu-belediyesi-backend && docker compose -f docker-compose.production.yml run --rm backup

# 3. Setup log rotation
nano /etc/logrotate.d/docker-containers
# Add:
/var/lib/docker/containers/*/*.log {
  rotate 7
  daily
  compress
  size=10M
  missingok
  delaycompress
  copytruncate
}

# 4. Monitor with script
nano ~/monitor.sh
```

```bash
#!/bin/bash
# Simple monitoring script
echo "=== System Resources ==="
free -h
df -h
echo ""
echo "=== Docker Containers ==="
docker ps
echo ""
echo "=== API Health ==="
curl -s http://localhost/health | jq
echo ""
echo "=== Database Size ==="
docker compose exec db psql -U postgres -d oltu_belediyesi -c "SELECT pg_size_pretty(pg_database_size('oltu_belediyesi'));"
```

```bash
chmod +x ~/monitor.sh
# Run hourly
crontab -e
# Add: 0 * * * * /home/oltu/monitor.sh > /home/oltu/monitor.log
```

### Prepare App Store Listings:

While server is setting up, prepare:

**Google Play Store:**
- [ ] App name: "Oltu Belediyesi"
- [ ] Short description (80 chars)
- [ ] Full description (4000 chars)
- [ ] Screenshots (8 required: phone + tablet)
- [ ] Feature graphic (1024x500)
- [ ] App icon (512x512)
- [ ] Privacy policy URL
- [ ] Category: Government / Local Services
- [ ] Content rating questionnaire

**Apple App Store:**
- [ ] App name
- [ ] Subtitle (30 chars)
- [ ] Description (4000 chars)
- [ ] Keywords (100 chars)
- [ ] Screenshots (6.5", 5.5", 12.9")
- [ ] App icon
- [ ] Privacy policy
- [ ] Category: Reference / Government

**Content Checklist:**
```
Screenshots needed:
1. Home screen with posts
2. Post detail with comments
3. Categories view
4. Notifications screen
5. Profile screen
6. Create comment screen
7. (Optional) Onboarding/welcome
8. (Optional) Settings

Descriptions:
- What the app does
- Key features
- Benefits for citizens
- Contact information
```

### Update Mobile App Config:

```typescript
// config/api.ts
const API_URL =
  process.env.NODE_ENV === 'production'
    ? 'https://api.oltu.gov.tr'  // Production
    : __DEV__
      ? 'http://localhost:3001'   // Development
      : 'http://staging.oltu.gov.tr';  // Staging

export default {
  apiUrl: API_URL,
  timeout: 30000,
  enableLogging: !process.env.NODE_ENV === 'production',
};
```

### Final Testing:

```bash
# Load test production server
autocannon -c 100 -d 60 https://api.oltu.gov.tr/v1/posts

# Expected results:
# - No errors
# - Response time < 200ms (p95)
# - Throughput > 100 req/sec
```

**Deliverable:** Production server ready, app pointing to production
**Timeline:** 3-5 days

---

## **PHASE 4: Launch** (Week 4)
**Cost: $60/month** | **Go live!**

### Pre-Launch Checklist:

#### Backend:
- [ ] Production server running smoothly
- [ ] SSL certificate valid
- [ ] Database backed up
- [ ] Monitoring active
- [ ] SMS working (Netgsm)
- [ ] All secrets strong and secure
- [ ] Rate limiting active
- [ ] CORS configured for app domain
- [ ] Admin account created
- [ ] Load tested successfully

#### Mobile App:
- [ ] Points to production API
- [ ] All features tested
- [ ] No debug code or console.logs
- [ ] Crash reporting setup (Sentry)
- [ ] Analytics setup (optional)
- [ ] Privacy policy uploaded
- [ ] Terms of service uploaded
- [ ] Version number set (1.0.0)
- [ ] Build signed for release

#### App Store Assets:
- [ ] Screenshots ready
- [ ] Descriptions written
- [ ] Icons prepared
- [ ] Privacy policy live
- [ ] Developer accounts active

### Launch Strategy:

**Day 1-2: Soft Launch**
```
Target: 20-50 beta users (staff, friends, family)

Actions:
1. Deploy app to production
2. Create admin post: "Welcome to Oltu Belediyesi App!"
3. Invite beta testers via:
   - Internal email
   - WhatsApp groups
   - Municipality staff
4. Monitor closely:
   - Check logs hourly
   - Watch for crashes
   - Monitor server resources
5. Fix critical bugs immediately
6. Gather feedback

Success criteria:
✓ No critical bugs
✓ Server stable
✓ Users can complete basic tasks
```

**Day 3-4: App Store Submission**

**Google Play Store:**
```bash
# 1. Build release APK/AAB
cd oltu-belediyesi-mobile
npm run build:android -- --release

# 2. Sign APK
# Follow: https://reactnative.dev/docs/signed-apk-android

# 3. Upload to Google Play Console
# - Go to console.play.google.com
# - Create new app
# - Fill in all details
# - Upload AAB
# - Submit for review

Timeline: 1-3 days review
```

**Apple App Store:**
```bash
# 1. Build release IPA
npm run build:ios -- --configuration Release

# 2. Archive in Xcode
# 3. Upload to App Store Connect
# 4. Fill in all metadata
# 5. Submit for review

Timeline: 1-7 days review
```

**Day 5-7: Controlled Rollout**
```
After apps are approved:

Week 1: Municipality staff + beta testers (100 users)
Week 2: Announce to 25% of population
Week 3: Announce to 50% of population
Week 4: Full public launch

Announcement channels:
- Municipality website
- Social media (Instagram, Facebook)
- Local newspapers
- Municipality vehicles (stickers)
- Municipality buildings (posters)
- SMS to registered citizens (optional)
```

### Day 1 Launch Checklist:

**Morning (Before Launch):**
```bash
# 1. Final backup
docker compose -f docker-compose.production.yml run --rm backup

# 2. Check server resources
docker stats

# 3. Verify all services healthy
docker compose -f docker-compose.production.yml ps

# 4. Test all endpoints
curl https://api.oltu.gov.tr/health
curl https://api.oltu.gov.tr/v1/posts

# 5. Check SSL
openssl s_client -connect api.oltu.gov.tr:443 -servername api.oltu.gov.tr

# 6. Verify monitoring active
tail -f /var/log/nginx/access.log
```

**During Launch:**
```bash
# Monitor in real-time
watch -n 5 'docker stats --no-stream'

# Watch logs
docker compose -f docker-compose.production.yml logs -f

# Monitor errors
docker compose -f docker-compose.production.yml logs -f | grep ERROR

# Check active users
docker compose exec db psql -U postgres -d oltu_belediyesi -c "SELECT COUNT(DISTINCT user_id) FROM notifications WHERE created_at > NOW() - INTERVAL '1 hour';"
```

**Evening (Review):**
- Review error logs
- Check server performance
- Note any issues
- Plan fixes for tomorrow

---

## **PHASE 5: Post-Launch** (Ongoing)
**Cost: $60-80/month** | **Monitor and scale**

### Week 1-2 After Launch:

**Daily Tasks:**
```bash
# Morning check
ssh oltu@production-server
cd oltu-belediyesi-backend

# Check health
./monitor.sh

# Review logs
docker compose logs --tail=100 api-1 | grep ERROR

# Check database size
docker compose exec db psql -U postgres -d oltu_belediyesi -c "
  SELECT
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
  FROM pg_tables
  WHERE schemaname = 'public'
  ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;"

# Monitor user growth
docker compose exec db psql -U postgres -d oltu_belediyesi -c "
  SELECT DATE(created_at) as day, COUNT(*) as new_users
  FROM users
  GROUP BY day
  ORDER BY day DESC
  LIMIT 7;"
```

### When to Scale:

**Add More RAM:**
```
If you see:
- Average memory > 80% for 24+ hours
- OOM (Out of Memory) errors
- Swap usage increasing

Action: Upgrade to 16GB server
Cost: Hetzner CPX41 €26/month ($30)
```

**Add Second Server:**
```
If you see:
- CPU consistently > 70%
- Response times > 300ms
- 300+ concurrent users regularly

Action: Add second server + load balancer
Cost: +$15/month (2 servers total)
```

**Add Dedicated Database:**
```
If you see:
- Database queries slow
- Database CPU > 70%
- 500+ active users

Action: Move PostgreSQL to dedicated server
Cost: +$15/month
```

### Monthly Tasks:

- [ ] Review server costs
- [ ] Check backup integrity
- [ ] Update dependencies
- [ ] Review user feedback
- [ ] Plan new features
- [ ] Security updates
- [ ] SSL certificate renewal (automatic)
- [ ] Database cleanup (old notifications)

---

## Cost Timeline

```
Phase 1 (Week 1-2): Development
├─ Cost: $0
└─ Just local development

Phase 2 (Week 2-3): Staging
├─ Small VPS: $5-12/month
├─ SMS testing: $5
└─ Total: ~$17 (one month only)

Phase 3-4 (Week 3-4): Production + Launch
├─ Production VPS: $15/month
├─ SMS: $45/month
└─ Total: $60/month

Phase 5 (Ongoing): Operations
├─ VPS: $15-30/month (depending on scale)
├─ SMS: $45-75/month (depending on users)
└─ Total: $60-105/month
```

**First Month Total: ~$77** (staging + production)
**Ongoing: $60-80/month**

---

## Quick Reference: What to Do When

```
NOW (Before any server):
└─ Implement backend fixes
└─ Test locally with Docker
└─ Complete mobile app features
└─ Test everything on localhost

AFTER backend + mobile app work locally:
└─ Get staging server ($5-12)
└─ Deploy backend to staging
└─ Test mobile app with staging server
└─ Test SMS integration

AFTER staging tests pass:
└─ Get production server ($15)
└─ Deploy to production
└─ Setup SSL, monitoring, backups
└─ Final testing

AFTER production is stable:
└─ Build mobile app release
└─ Submit to app stores
└─ Soft launch (beta users)
└─ Full public launch

AFTER launch:
└─ Monitor daily
└─ Fix bugs quickly
└─ Plan features
└─ Scale as needed
```

---

## Emergency Contacts & Resources

**If server crashes:**
```bash
# Restart all services
docker compose -f docker-compose.production.yml restart

# If that fails, rebuild
docker compose -f docker-compose.production.yml down
docker compose -f docker-compose.production.yml up -d

# Worst case: restore from backup
# See DOCKER_DEPLOYMENT_GUIDE.md
```

**Support Resources:**
- Hetzner Support: support@hetzner.com
- Netgsm Support: https://www.netgsm.com.tr/destek
- Docker Docs: https://docs.docker.com
- PostgreSQL Docs: https://www.postgresql.org/docs/

---

## Summary

**The RIGHT order:**

1. **Week 1-2:** Finish development, test locally ✅
2. **Week 2:** Get staging server, test integration ✅
3. **Week 3:** Get production server, deploy ✅
4. **Week 4:** Submit to stores, soft launch ✅
5. **Ongoing:** Monitor, scale, improve ✅

**Don't get droplet until:**
- Backend works locally
- Mobile app works with local backend
- You've tested everything

**Get staging first** ($5-12) to test, **then production** ($15-60).

**Total time to launch:** 3-4 weeks
**Total cost:** $60-80/month ongoing

Ready to start Phase 1? 🚀
