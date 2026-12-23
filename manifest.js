// Manifest endpoint fallback: ikon instalasi Android selalu memakai aset PWA BeeSmart tetap.
module.exports = async function handler(req, res) {
  const ua = String((req && req.headers && req.headers['user-agent']) || '');
  const android = /Android/i.test(ua);
  const icons = android
    ? [
        { src: '/pwa-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/pwa-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    : [{ src: '/beesmart-logo.png', sizes: '383x383', type: 'image/png', purpose: 'any' }];
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.status(200).json({ id:'/', name:'BeeSmart - Be Consistent, Be Better!', short_name:'BeeSmart',
    description:'Sistem Mandiri Anak Rajin dan Takwa', start_url:'/', scope:'/', display:'standalone',
    orientation:'portrait-primary', background_color:'#000000', theme_color:'#087b53', icons });
};
