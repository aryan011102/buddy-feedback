// Vercel serverless function: relays feedback submissions to a Notion database.
// Requires two environment variables (set in Vercel project settings):
//   NOTION_TOKEN        - your Notion internal integration secret (starts with "ntn_" or "secret_")
//   NOTION_DATABASE_ID  - the ID of the database where feedback rows are created

const NOTION_VERSION = '2022-06-28';

// Uploads a base64 data URL to Notion's file-upload API and returns the
// file_upload id, which can then be attached to a page property or block.
async function uploadImageToNotion(token, dataUrl) {
  const match = /^data:(.+?);base64,(.*)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const ext = (mime.split('/')[1] || 'png').replace('jpeg', 'jpg');

  // 1. Create the file upload object.
  const createRes = await fetch('https://api.notion.com/v1/file_uploads', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  if (!createRes.ok) {
    throw new Error('Failed to create Notion file upload.');
  }
  const { id, upload_url } = await createRes.json();

  // 2. Send the bytes.
  const formData = new FormData();
  formData.append('file', new Blob([buffer], { type: mime }), `screenshot.${ext}`);
  const sendRes = await fetch(upload_url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
    },
    body: formData,
  });
  if (!sendRes.ok) {
    throw new Error('Failed to send file bytes to Notion.');
  }
  return id;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const token = process.env.NOTION_TOKEN;
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!token || !databaseId) {
    return res.status(500).json({ error: 'Server not configured. Missing Notion credentials.' });
  }

  const { version, device, category, feature, priority, reporter, message, image } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Description is required.' });
  }

  // The title column gets an at-a-glance summary so the Notion table is
  // scannable: "[P0] Chats — first line of the description".
  const firstLine = message.trim().split('\n')[0];
  const title = `[${priority || 'P1'}] ${feature || 'Other'} — ${firstLine}`.slice(0, 200);

  // Property names below must match your Notion database column names exactly
  // (see README for the schema).
  const properties = {
    Name: {
      title: [{ text: { content: title } }],
    },
    Description: {
      rich_text: [{ text: { content: message.slice(0, 1900) } }],
    },
    Category: {
      select: { name: category || 'Other' },
    },
    Feature: {
      select: { name: feature || 'Other' },
    },
    Priority: {
      select: { name: priority || 'P1' },
    },
    Status: {
      select: { name: 'New' },
    },
  };

  if (device && device.trim()) {
    properties.Device = { select: { name: device.trim() } };
  }
  if (version && version.trim()) {
    properties.Version = { rich_text: [{ text: { content: version.trim().slice(0, 100) } }] };
  }
  if (reporter && reporter.trim()) {
    properties['Reported by'] = { rich_text: [{ text: { content: reporter.trim().slice(0, 100) } }] };
  }

  // Attach a screenshot if one was provided. If the upload fails we still save
  // the feedback rather than dropping the whole submission.
  if (image && typeof image === 'string' && image.startsWith('data:image/')) {
    try {
      const fileUploadId = await uploadImageToNotion(token, image);
      if (fileUploadId) {
        properties.Screenshot = {
          files: [{ type: 'file_upload', file_upload: { id: fileUploadId }, name: 'screenshot.jpg' }],
        };
      }
    } catch (err) {
      console.error('Image upload failed, saving feedback without it:', err);
    }
  }

  try {
    const notionRes = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        parent: { database_id: databaseId },
        properties,
      }),
    });

    if (!notionRes.ok) {
      const detail = await notionRes.json().catch(() => ({}));
      console.error('Notion API error:', notionRes.status, detail);
      return res.status(502).json({ error: 'Could not save to Notion.', detail: detail.message });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Request failed:', err);
    return res.status(500).json({ error: 'Unexpected error.' });
  }
}
