import './globals.css';
import Snow from '@/components/Snow';
import Lights from '@/components/Lights';

export const metadata = { title: "Santa's Wishlist", description: 'Make a wish, share the joy, and let the magic of Christmas begin!' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Mountains+of+Christmas:wght@700&family=Nunito:wght@400;700;800&display=swap" rel="stylesheet" />
      </head>
      <body><Snow /><Lights />{children}</body>
    </html>
  );
}
