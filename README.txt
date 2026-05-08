DISTRICT PVP WHITELIST BOT

FEATURES
- /setup-whitelist panel
- 6 main whitelist questions
- Staff role users receive applications in DM
- Staff can Approve or Reject with reason
- Verified role is given only when approved
- User gets DM for approval/rejection
- Application status channel messages auto-delete after 5 minutes

SETUP
1. Rename .env.example to .env

2. Fill:
DISCORD_TOKEN
CLIENT_ID
GUILD_ID
VERIFIED_ROLE_ID
STAFF_ROLE_ID
APPLICATION_STATUS_CHANNEL_ID

3. Install:
npm install

4. Deploy slash command:
npm run deploy

5. Start:
npm start

IMPORTANT
- Bot role must be above Verified role and Staff role in Discord role settings.
- Bot needs Manage Roles permission.
- Reset your token if you shared it anywhere.
