export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 40 }}>
        {children}
      </body>
    </html>
  );
}
