import {Link} from 'react-router';
import {Logo} from '../components/Icons.jsx';
import {Callout} from '../components/ui.jsx';

const FEATURES = ['Weekly meal planning', 'Shopping lists from your plan', 'Recipes that fit your diet'];

// Login is built separately. These screens collect nothing until it is connected.
export function AuthPage({mode}) {
  const signUp = mode === 'sign-up';
  return (
    <main className="grid min-h-dvh md:grid-cols-2">
      <aside className="flex flex-col justify-between gap-10 bg-forest p-8 text-white md:p-12">
        <Logo />
        <div>
          <h1 className="text-4xl leading-tight font-bold md:text-5xl">Make room<br />for good food.</h1>
          <ul className="mt-6 grid gap-2 text-[#d2eadb]">{FEATURES.map(feature => <li key={feature}>{feature}</li>)}</ul>
        </div>
        <span />
      </aside>
      <section className="m-auto grid w-full max-w-md gap-4 p-8">
        <h2 className="text-2xl font-bold">{signUp ? 'Create your Cooked account' : 'Sign in to Cooked'}</h2>
        <Callout tone="warn">Accounts are not connected yet. You can use the app with the demo kitchen.</Callout>
        <Link to="/" className="btn btn-primary">Open the demo kitchen</Link>
        <Link to={signUp ? '/sign-in' : '/sign-up'} className="text-center text-sm text-forest underline">
          {signUp ? 'I already have an account' : 'Create an account'}
        </Link>
      </section>
    </main>
  );
}
