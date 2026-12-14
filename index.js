const express = require('express');
const app = express();

const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const BOT_TOKEN = process.env.BOT_TOKEN;
const REDIRECT_URI = process.env.REDIRECT_URI; // e.g., https://onrender.com

// Replace these with your actual staff members' Discord User IDs
const STAFF_IDS = [
  '1306910312179433484',
  '1233526924035231775',
  '845722822192922625',
  '1111208955356655667',
  '1036064518687694860',
  '1231605245126381699',
  '1339631146983493695'
];

// 1. Register Linked Role Metadata automatically on startup
async function registerMetadata() {
  const url = `https://discord.com{CLIENT_ID}/role-connections/metadata`;
  const body = [
    {
      key: 'is_staff',
      name: 'Server Staff',
      description: 'Verified server staff member',
      type: 7 // Boolean Equal
    }
  ];

  const res = await fetch(url, {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bot ${BOT_TOKEN}`,
    },
  });

  if (res.ok) {
    console.log('Successfully registered Linked Role metadata!');
  } else {
    console.error('Failed to register metadata:', await res.text());
  }
}

// 2. Verification Route (Discord opens this when a user clicks the Linked Role)
app.get('/linked-role', (req, res) => {
  const encodedRedirect = encodeURIComponent(REDIRECT_URI);
  const authUrl = `https://discord.com{CLIENT_ID}&redirect_uri=${encodedRedirect}&response_type=code&scope=role_connections.write%20identify`;
  res.redirect(authUrl);
});

// 3. OAuth2 Callback Route (Discord sends the user back here after they click Authorize)
app.get('/discord-oauth-callback', async (req, res) => {
  const code = req.query.code;
  if (!code) return res.status(400).send('Missing authorization code.');

  try {
    // Exchange the code for an access token
    const tokenRes = await fetch('https://discord.com', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
      }),
    });
    const tokens = await tokenRes.json();

    // Get the user's Discord profile
    const userRes = await fetch('https://discord.com', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const user = await userRes.json();

    // Check if their User ID is in your STAFF_IDS list
    const isStaff = STAFF_IDS.includes(user.id) ? 1 : 0;

    // Push the metadata to Discord
    await fetch(`https://discord.com{CLIENT_ID}/role-connection`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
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
      res.send('Verification complete, but your Discord ID is not on the staff list.');
    }
  } catch (err) {
    console.error(err);
    res.status(500).send('Something went wrong during verification.');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  registerMetadata();
});

