import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Car Hunt — La chasse aux annonces',
  description: 'Jeu multijoueur de recherche de voitures sur AutoScout24',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <div className="max-w-6xl mx-auto px-4 py-6">{children}</div>
      </body>
    </html>
  );
}
