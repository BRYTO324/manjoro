'use client';

import dynamic from 'next/dynamic';

const AdminApp = dynamic(() => import('@/admin/AdminApp'), {
  ssr: false,
  loading: () => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#F0FAFF' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{
          width: 40, height: 40, border: '4px solid #e2e8f0',
          borderTopColor: '#023E8A', borderRadius: '50%',
          animation: 'spin 0.8s linear infinite', margin: '0 auto 12px'
        }} />
        <p style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Loading Admin Panel...</p>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  ),
});

export default function AdminPage() {
  return <AdminApp />;
}
