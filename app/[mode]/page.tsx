import Game from './game'

// Prerendered so the shell of both modes is a plain static file the service worker can precache (see app/sw.js/route.ts).
// The grid itself comes from the query string and is read on the client.
export const dynamicParams = false
export const generateStaticParams = () => [{ mode: 'g' }, { mode: 'r' }]

export default function Page() {
  return <Game />
}
