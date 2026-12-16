export interface DocEntry { slug: string; title: string; summary: string }
export interface DocGroup { title: string; pages: DocEntry[] }

/** Left menu. Each entry is its own page at /docs/<slug>. */
export const DOC_GROUPS: DocGroup[] = [
  { title: 'Start here', pages: [
    { slug: 'introduction', title: 'Introduction', summary: 'What Nullpools is and what it is for.' },
    { slug: 'quick-start', title: 'Quick start', summary: 'Create an account, fund it, trade, withdraw.' },
    { slug: 'concepts', title: 'Key ideas', summary: 'The few terms everything else builds on.' },
  ] },
  { title: 'Using Nullpools', pages: [
    { slug: 'account', title: 'Your account', summary: 'Recovery words, the passphrase and what an account id is.' },
    { slug: 'deposit', title: 'Deposit', summary: 'Three ways to put funds into your account.' },
    { slug: 'private-route', title: 'Private route', summary: 'Fund or empty your account without linking your wallet to it.' },
    { slug: 'swap', title: 'Swap', summary: 'Trade tokens from your account.' },
    { slug: 'markets', title: 'Markets and liquidity', summary: 'Create a market, add liquidity, earn fees.' },
    { slug: 'withdraw', title: 'Withdraw', summary: 'Sign a withdrawal and let a relayer send it.' },
    { slug: 'orders', title: 'Orders and cancelling', summary: 'Track, expire and cancel signed orders.' },
  ] },
  { title: 'The protocol', pages: [
    { slug: 'how-it-works', title: 'How it works', summary: 'Accounts, the vault, relayers and the ledger.' },
    { slug: 'fees', title: 'Fees', summary: 'Pool fees, relayer fees and who gets what.' },
    { slug: 'chains', title: 'Chains', summary: 'Where the vault runs and how a chain is switched on.' },
    { slug: 'relayers', title: 'Relayers', summary: 'Who sends orders and how to become one.' },
    { slug: 'ledger', title: 'Starknet ledger', summary: 'The optional public mailbox for signed orders.' },
    { slug: 'contracts', title: 'Contracts', summary: 'Addresses, functions and events.' },
  ] },
  { title: 'Trust and safety', pages: [
    { slug: 'privacy', title: 'What is private', summary: 'What Nullpools hides, and what stays public.' },
    { slug: 'security', title: 'Security and risks', summary: 'Trust assumptions, known limits, audit status.' },
    { slug: 'operate', title: 'Run it yourself', summary: 'Deploy contracts, run a relayer, configure the app.' },
    { slug: 'faq', title: 'FAQ', summary: 'Short answers to common questions.' },
  ] },
];

export const ALL_DOCS: DocEntry[] = DOC_GROUPS.flatMap((g) => g.pages);
export const docIndex = (slug: string) => ALL_DOCS.findIndex((p) => p.slug === slug);
