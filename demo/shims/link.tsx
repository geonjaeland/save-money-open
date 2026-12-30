import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"a">, "href"> & { href: string; replace?: boolean; scroll?: boolean; prefetch?: boolean };
export default function Link({ href, replace: _r, scroll: _s, prefetch: _p, ...rest }: Props) {
  return <a href={href.startsWith("/") ? `#${href}` : href} {...rest} />;
}
