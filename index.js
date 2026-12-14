const express = require('express');
const app = express();

const CLIENT_ID = (process.env.CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.CLIENT_SECRET || '').trim();
const BOT_TOKEN = (process.env.BOT_TOKEN || '').trim();

const RENDER_BASE = 'https://' + 'discord-staff-role' + '.onrender.com';
const REDIRECT_URI = RENDER_BASE + '/discord-oauth-callback';

const DISCORD_BASE = 'https://' + 'discord.com';
const API_BASE = DISCORD_BASE + '/api/v10';

const STAFF_IDS = [
  '1306910312179433484',
  '1233526924035231775',
  '845722822192922625',
  '1111208955356655667',
  '1036064518687694860',
  '1231605245126381699',
  '1339631146983493695'
];

async function registerMetadata() {
  const url = API_BASE + '/applications/' + CLIENT_ID + '/role-connections/metadata';
  const body = [
    {
      key: 'is_staff',
      name: 'Server Staff',
      description: 'Verified server staff member',
      type: 7
    }
  ];

  const res = await fetch(url, {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bot ' + BOT_TOKEN,
    },
  });

  if (res.ok) {
    console.log('Successfully registered Linked Role metadata!');
  } else {
    console.error('Failed to register metadata:', await res.text());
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
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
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
      headers: { Authorization: 'Bearer ' + tokens.access_token },
    });
    const user = await userRes.json();

    const isStaff = STAFF_IDS.includes(user.id) ? 1 : 0;

    await fetch(API_BASE + '/users/@me/applications/' + CLIENT_ID + '/role-connection', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + tokens.access_token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        platform_name: 'Staff Portal',
        platform_username: user.username,
        metadata: { is_staff: isStaff },
      }),
    });

    if (isStaff) {
      res.send('Success! You are verified as Staff. You can return to Discord now.');
    } else {
      res.send('Verification complete, but your Discord ID (' + user.id + ') is not on the staff list.');
    }
  } catch (err) {
    console.error(err);
    res.status(500).send('Something went wrong during verification.');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
  registerMetadata();
});
