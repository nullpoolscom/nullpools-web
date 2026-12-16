const onPhone = () => typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent);

/** On a phone a wallet connects reliably only from its own in-app browser. Hidden once a wallet is injected. */
export default function ConnectHint() {
  if (!onPhone() || (window as { ethereum?: unknown }).ethereum) return null;
  return <p className="text-[11px] text-[#9d96b2]">On a phone, open this page inside your wallet app&apos;s browser, then connect.</p>;
}
