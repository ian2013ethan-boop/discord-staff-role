const express = require('express');
const { Client, GatewayIntentBits, ActivityType } = require('discord.js');

const app = express();

const CLIENT_ID = (process.env.CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.CLIENT_SECRET || '').trim();
const BOT_TOKEN = (process.env.BOT_TOKEN || '').trim();

const RENDER_BASE = 'https://' + 'discord-staff-role' + '.onrender.com';
const REDIRECT_URI = RENDER_BASE + '/discord-oauth-callback';

const DISCORD_BASE = 'https://' + 'discord.com';
const API_BASE = DISCORD_BASE + '/api/v10';
const USER_AGENT = 'DiscordBot (' + RENDER_BASE + ', 1.0.0)';

const OWNER_IDS = [
  '1306910312179433484'
];

const ADMIN_IDS = [
  '1095403496917966938',
  '1036064518687694860',
  '1233526924035231775'
];

const MOD_IDS = [
  '845722822192922625',
  '1111208955356655667',
  '1231605245126381699',
  '1339631146983493695'
];

const STAFF_IDS = [
  '1255512394692825110',
  '1192970376691580980',
  '1095403496917966938'
];

// --- 1. DISCORD.JS BOT SETUP ---
const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

client.once('ready', () => {
  console.log('Bot is online as ' + client.user.tag);
  client.user.setActivity('Staff Verification', { type: ActivityType.Watching });
});

client.login(BOT_TOKEN).catch((err) => {
  console.error('Discord.js login error (likely 429 rate limit on Render):', err.message);
});

// --- 2. LINKED ROLES METADATA & OAUTH2 ---
async function registerMetadata() {
  const url = API_BASE + '/applications/' + CLIENT_ID + '/role-connections/metadata';
  const body = [
    { key: 'is_owner', name: 'Owner', description: 'Verified server owner', type: 7 },
    { key: 'is_admin', name: 'Admin', description: 'Verified server administrator', type: 7 },
    { key: 'is_mod', name: 'Mod', description: 'Verified server moderator', type: 7 },
    { key: 'is_staff', name: 'Server Staff', description: 'Verified server staff member', type: 7 }
  ];

  const res = await fetch(url, {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
      Authorization: 'Bot ' + BOT_TOKEN,
    },
  });

  const text = await res.text();
  if (res.ok) {
    return 'SUCCESS: ' + text;
  } else {
    return 'ERROR (' + res.status + '): ' + text;
  }
}

app.get('/linked-role', (req, res) => {
  const encodedRedirect = encodeURIComponent(REDIRECT_URI);
  const authUrl = DISCORD_BASE + '/oauth2/authorize?client_id=' + CLIENT_ID + '&redirect_uri=' + encodedRedirect + '&response_type=code&scope=role_connections.write%20identify';
  res.redirect(authUrl);
});

app.get('/discord-oauth-callback', async (req, res) => {
  const code = req.query.code;
  if (!code) return res.status(400).send('Missing authorization code.');

  try {
    const tokenRes = await fetch(API_BASE + '/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: REDIRECT_URI,
      }),
    });
    const tokens = await tokenRes.json();

    if (!tokens.access_token) {
      return res.send('Token Error: ' + JSON.stringify(tokens));
    }

    const userRes = await fetch(API_BASE + '/users/@me', {
      headers: {
        Authorization: 'Bearer ' + tokens.access_token,
        'User-Agent': USER_AGENT,
      },
    });
    const user = await userRes.json();

    const isOwner = OWNER_IDS.includes(user.id) ? 1 : 0;
    const isAdmin = ADMIN_IDS.includes(user.id) ? 1 : 0;
    const isMod = MOD_IDS.includes(user.id) ? 1 : 0;
    const isStaff = STAFF_IDS.includes(user.id) ? 1 : 0;

    await fetch(API_BASE + '/users/@me/applications/' + CLIENT_ID + '/role-connection', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + tokens.access_token,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({
        platform_name: 'Staff Portal',
        platform_username: user.username,
        metadata: {
          is_owner: isOwner,
          is_admin: isAdmin,
          is_mod: isMod,
          is_staff: isStaff
        },
      }),
    });

    if (isOwner || isAdmin || isMod || isStaff) {
      res.send('Success! Your rank has been verified. You can return to Discord now.');
    } else {
      res.send('Verification complete, but your Discord ID (' + user.id + ') is not on any staff list.');
    }
  } catch (err) {
    console.error(err);
    res.status(500).send('Something went wrong during verification.');
  }
});

app.get('/register-metadata', async (req, res) => {
  const result = await registerMetadata();
  res.send(result);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Web server running on port ' + PORT);
});
