import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

// Web & iOS PWA HTML shell for the Xensyisme native-parity app.
export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <title>Xensyisme</title>
        <meta name="theme-color" content="#101113" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Xensyisme" />
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" href="/icon-512.png" />

        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: darkShellCss }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const darkShellCss = `
html, body {
  background-color: #101113;
  color: #F1F1F2;
  overscroll-behavior-y: none;
}
`;
