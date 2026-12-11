import {Link} from 'react-router';
import {Icon, Logo} from '../components/Icons.jsx';
import {Plates} from '../components/Plates.jsx';
import {usePageTitle} from '../hooks.js';

const STEPS = [
  ['fridge', 'Add what is in your fridge', 'Type an ingredient, how much you have and when it expires. Cooked converts it to grams so recipes can use it.'],
  ['planner', 'Get a week of meals', 'Breakfast, lunch and dinner for every day left in the week, built around your diet, allergies and the food that expires first.'],
  ['shopping', 'Buy only what is missing', 'The shopping list holds what your fridge cannot cover, in whole packs, with a Talabat Mart link for each item.']
];

const DETAILS = [
  ['alert', 'Allergies are a hard rule', 'A recipe with one of your allergens is never planned, and never offered as a swap.'],
  ['budget', 'A weekly budget in BD', 'See the week’s estimated cost before you shop. When it runs over, Cooked suggests cheaper meals.'],
  ['refresh', 'Plans that follow your week', 'Mark meals cooked or skipped, swap or lock them, then replan the days that are left.'],
  ['flame', 'Nutrition for every recipe', 'Calories, protein, carbs, fat and fibre per serving, against your own daily target.']
];

const RECIPES = [
  ['cooked-02', 'Blueberry pancakes'],
  ['cooked-12', 'Avocado chicken salad'],
  ['cooked-34', 'Lemon lentil soup'],
  ['cooked-26', 'Beef tomato spaghetti'],
  ['cooked-37', 'Chickpea pumpkin curry'],
  ['cooked-03', 'Avocado egg toast']
];

export function Landing() {
  usePageTitle(null);
  return (
    <div className="min-h-dvh bg-paper">
      <a href="#main" className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-forest focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <header className="bg-forest text-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-4 md:px-8">
          <Link to="/" aria-label="Cooked home"><Logo /></Link>
          <nav aria-label="Main navigation" className="flex items-center gap-1.5 sm:gap-2">
            <Link to="/recipes" className="btn btn-small hidden border-transparent bg-transparent text-sage hover:bg-white/10 hover:text-white sm:inline-flex">Recipes</Link>
            <Link to="/sign-in" className="btn btn-small border-white/25 bg-transparent text-white hover:bg-white/10">Sign in</Link>
            <Link to="/sign-up" className="btn btn-small hidden border-paper bg-paper text-forest hover:bg-white min-[400px]:inline-flex">Create account</Link>
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <section className="bg-forest text-white">
          <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-5 pt-8 pb-14 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:px-8 md:pt-14 md:pb-20">
            <div>
              <h1 className="font-display text-[42px] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[56px] lg:text-[68px]">
                Plan the week around what’s already in your fridge.
              </h1>
              <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-sage">
                Cooked turns your groceries and their expiry dates into seven days of meals, then lists only what you still need to buy, priced in Bahraini dinar.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/sign-up" className="btn h-12 border-paper bg-paper px-6 text-[15px] text-forest hover:bg-white">Create a free account</Link>
                <Link to="/recipes" className="btn h-12 border-white/30 bg-transparent px-6 text-[15px] text-white hover:bg-white/10">Browse recipes</Link>
              </div>
            </div>
            <Plates />
          </div>
        </section>

        <section aria-labelledby="how" className="mx-auto max-w-[1200px] px-5 py-16 md:px-8 md:py-24">
          <h2 id="how" className="font-display max-w-[20ch] text-[32px] leading-tight font-bold tracking-[-0.03em] md:text-[40px]">From a full fridge to a full week in three steps</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map(([icon, title, text], index) => (
              <li key={title} className="relative">
                <div className="flex items-center gap-3">
                  <span className="num grid size-10 place-items-center rounded-full bg-forest font-display text-lg font-bold text-white">{index + 1}</span>
                  <Icon name={icon} className="size-6 text-forest-soft" />
                </div>
                <h3 className="font-display mt-4 text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="recipes-strip" className="bg-mint">
          <div className="mx-auto max-w-[1200px] px-5 py-16 md:px-8 md:py-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="recipes-strip" className="font-display max-w-[22ch] text-[32px] leading-tight font-bold tracking-[-0.03em] md:text-[40px]">40 recipes, each with its nutrition and cost</h2>
              <Link to="/recipes" className="btn">See all recipes<Icon name="right" className="size-4" /></Link>
            </div>
            <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
              {RECIPES.map(([id, title]) => (
                <li key={id}>
                  <Link to={`/recipes/${id}`} className="group block text-center">
                    <img src={`/recipes/${id}-360.webp`} alt="" width="180" height="180" loading="lazy" className="plate mx-auto aspect-square w-full max-w-[180px] border-[5px] transition-transform duration-300 ease-(--ease-out-quint) group-hover:-translate-y-1" />
                    <span className="mt-3 block font-semibold group-hover:underline">{title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="details" className="mx-auto max-w-[1200px] px-5 py-16 md:px-8 md:py-24">
          <h2 id="details" className="font-display max-w-[20ch] text-[32px] leading-tight font-bold tracking-[-0.03em] md:text-[40px]">Built for real weeks, not perfect ones</h2>
          <ul className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {DETAILS.map(([icon, title, text]) => (
              <li key={title} className="flex gap-4">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-mint text-forest"><Icon name={icon} className="size-5" /></span>
                <div>
                  <h3 className="font-display text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="px-5 pb-16 md:px-8 md:pb-24">
          <div className="mx-auto grid max-w-[1200px] gap-6 rounded-[2rem] bg-forest px-6 py-10 text-white md:grid-cols-[1fr_auto] md:items-center md:px-12 md:py-14">
            <div>
              <h2 className="font-display text-[30px] leading-tight font-bold tracking-[-0.03em] md:text-[36px]">Start with what you have</h2>
              <p className="mt-2 max-w-[50ch] text-sage">An account is free. Add a few items from your fridge and your first week is planned in a minute.</p>
            </div>
            <Link to="/sign-up" className="btn h-12 border-paper bg-paper px-6 text-[15px] text-forest hover:bg-white">Create a free account</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[14px] text-muted md:px-8">
          <Logo tone="dark" className="scale-90 origin-left" />
          <p>A COSC 484/485 Web Engineering project. Prices are Talabat Mart listing estimates.</p>
          <nav aria-label="Footer" className="flex gap-4">
            <Link to="/recipes" className="hover:text-forest hover:underline">Recipes</Link>
            <Link to="/sign-in" className="hover:text-forest hover:underline">Sign in</Link>
            <Link to="/sign-up" className="hover:text-forest hover:underline">Create account</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
