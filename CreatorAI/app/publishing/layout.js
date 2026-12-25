import AppNav from '@/components/AppNav';
import ApiKeyProvider from '@/components/ApiKeyProvider';

export default function PublishingLayout({ children }) {
  return (
    <>
      <AppNav />
      <main className="pt-16"><ApiKeyProvider>{children}</ApiKeyProvider></main>
    </>
  );
}
