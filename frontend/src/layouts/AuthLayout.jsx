export function AuthLayout({ children }) {
  return (
    <div className="auth-page">
      <main className="auth-card">{children}</main>
    </div>
  );
}
