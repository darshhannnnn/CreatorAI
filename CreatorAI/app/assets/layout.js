import AppNav from '@/components/AppNav';

export default function AssetsLayout({ children }) {
  return (
    <>
      <AppNav />
      <main className="pt-20">{children}</main>
    </>
  );
}
