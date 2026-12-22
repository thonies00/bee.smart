module.exports = async function handler(req, res) {
  const fallback = [
    { src: '/pwa-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/pwa-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/pwa-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/pwa-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ];
  let icons = fallback;
  try {
    const url = 'https://wijuktbztiujpyqqtrqr.supabase.co/rest/v1/app_settings?select=setting_key,setting_value&setting_key=in.(PWA_ICON_192,PWA_ICON_512)';
    const response = await fetch(url, {
      headers: {
        apikey: 'sb_publishable_QeNa8nPpmtpY3SkBFuMqpg_0mla1imo',
        Authorization: 'Bearer sb_publishable_QeNa8nPpmtpY3SkBFuMqpg_0mla1imo',
        'Accept-Profile': 'beesmart'
      }
    });
    if (response.ok) {
      const rows = await response.json();
      const values = Object.fromEntries((rows || []).map(row => [row.setting_key, row.setting_value]));
      if (values.PWA_ICON_192 && values.PWA_ICON_512) {
        icons = [
          { src: values.PWA_ICON_192, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: values.PWA_ICON_512, sizes: '512x512', type: 'image/png', purpose: 'any' }
        ];
      }
    }
  } catch (_) { /* fallback icons remain available */ }
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.status(200).json({
    id: '/', name: 'BeeSmart - Be Consistent, Be Better!', short_name: 'BeeSmart',
    description: 'Sistem Mandiri Anak Rajin dan Takwa', start_url: '/', scope: '/',
    display: 'standalone', orientation: 'portrait-primary', background_color: '#063b2b',
    theme_color: '#087b53', icons
  });
};
