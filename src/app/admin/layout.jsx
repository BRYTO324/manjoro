// Admin panel has its own layout — no navbar, no user frontend chrome
export const metadata = {
  title: 'Manjaro Admin Panel',
  description: 'Administrative dashboard for Manjaro platform operations.',
};

export default function AdminLayout({ children }) {
  return (
    <div className="admin-shell" style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}>
      {children}
    </div>
  );
}
