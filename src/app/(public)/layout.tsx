import { AppProviders } from '@/components/providers/AppProviders';

/** Public shell: light default, no server-side theme persistence. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <AppProviders initialTheme="light">{children}</AppProviders>;
}
