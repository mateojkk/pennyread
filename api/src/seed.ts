import { config } from './config.js';
import { nowIso, openDb, type DB } from './db.js';

interface SeedSection {
  title: string;
  body: string;
}
interface SeedPiece {
  id: string;
  publisherEmail: string;
  category: string;
  title: string;
  description: string;
  sections: SeedSection[];
}

const PUBLISHERS = [
  { email: 'maya.collins@pennyread.example', name: 'Maya Collins' },
  { email: 'daniel.ortiz@pennyread.example', name: 'Daniel Ortiz' },
];

const CATEGORIES = [
  { id: 'academics', name: 'Academics', chat: 'Chat with a tutor' },
  { id: 'essays', name: 'Essays', chat: 'Chat with the author' },
];

const PIECES: SeedPiece[] = [
  {
    id: 'piece-macro-notes',
    publisherEmail: 'maya.collins@pennyread.example',
    category: 'academics',
    title: 'Intro to Macroeconomics: Exam Notes',
    description: 'Five short sections that cover the ideas most first-year macro exams ask about, with worked examples and exam tips.',
    sections: [
      {
        title: 'What GDP measures, and what it misses',
        body: 'Gross domestic product is the market value of all final goods and services produced inside a country in a given period. You can measure it three ways, and they should agree: add up spending (consumption plus investment plus government spending plus net exports), add up incomes, or add up value added at each stage of production.\n\nNominal GDP uses current prices. Real GDP uses the prices of a base year, so it tells you about output rather than inflation. GDP leaves out unpaid work, most of the informal economy, environmental damage, and says nothing about how income is shared.\n\nExam tip: always say which measure you are using, and remember that GDP is a flow (per year), not a stock.',
      },
      {
        title: 'Inflation and unemployment',
        body: 'Inflation is a sustained rise in the general price level, usually measured by the percentage change in a consumer price index. The index tracks the cost of a fixed basket of goods, so it can overstate inflation when people switch to cheaper substitutes.\n\nDemand-pull inflation comes from spending growing faster than output. Cost-push inflation comes from rising input costs, such as energy.\n\nUnemployment comes in three kinds. Frictional is the short gap between jobs. Structural is a mismatch between skills and openings. Cyclical rises in recessions. The natural rate is frictional plus structural. In the short run, the Phillips curve shows a trade-off between inflation and unemployment, but it shifts when expectations change.',
      },
      {
        title: 'Aggregate demand and aggregate supply',
        body: 'The aggregate demand curve slopes down because a lower price level raises real wealth, lowers interest rates, and makes exports cheaper. It shifts when consumption, investment, government spending or net exports change for reasons other than the price level.\n\nIn the short run, aggregate supply slopes up because wages and some prices adjust slowly. In the long run it is vertical at potential output. An oil price spike shifts short-run supply left and gives you higher prices and lower output at the same time, which is called stagflation.\n\nExam tip: draw the diagram first, label both axes, and shift only one curve per event.',
      },
      {
        title: 'Fiscal policy and the multiplier',
        body: 'Fiscal policy means changes in government spending and taxes. A rise in spending shifts aggregate demand right, and the final effect is larger than the first round because income gets re-spent. The simple multiplier is one divided by (1 minus the marginal propensity to consume). If households spend 80 cents of each extra dollar, the multiplier is 5.\n\nThe multiplier is smaller in practice because of taxes, imports, and crowding out, where government borrowing pushes interest rates up and reduces private investment. Automatic stabilisers, such as unemployment benefits, soften recessions without any new decision. Discretionary policy suffers from lags in recognising, deciding, and acting.',
      },
      {
        title: 'Monetary policy and interest rates',
        body: 'Central banks steer the economy mainly through a policy interest rate. They move it by buying or selling government bonds in open market operations, by setting the rate they pay on reserves, and sometimes by changing reserve requirements.\n\nA lower rate makes borrowing cheaper, raises investment and consumption, weakens the currency, and shifts aggregate demand right. Many central banks target inflation at around two percent and adjust the rate when forecasts move away from it.\n\nLimits to remember: policy works with a lag, and when rates are near zero the bank has less room to cut, so it may turn to asset purchases instead.',
      },
    ],
  },
  {
    id: 'piece-pay-for-the-paragraph',
    publisherEmail: 'daniel.ortiz@pennyread.example',
    category: 'essays',
    title: 'Pay for the Paragraph: A Case for Smaller Writing',
    description: 'An essay on why readers and writers might both be better off if writing were sold in small pieces.',
    sections: [
      {
        title: 'The subscription problem',
        body: 'Most writing online is sold in an awkward way. You are asked to commit to a monthly fee for a writer you have read once. Many people say no, not because the writing is bad, but because the commitment is out of proportion to the thing they wanted, which was a single good essay on a single afternoon.\n\nThe result is a long line of readers who would happily pay a little and never pay anything. Writers see the traffic and none of the income.',
      },
      {
        title: 'What a paragraph is worth',
        body: 'Try this: think of the last piece that taught you something you still use. What would you have paid for it? Not for the writer, not for a year of the writer, just for that piece. Most people name a small, specific number. It is rarely zero, and it is rarely the price of a subscription.\n\nSmall prices are not small if many people pay them. They only look small to systems that cannot move them without losing a large share to fees.',
      },
      {
        title: 'Writers learn from small signals',
        body: 'When a reader pays for section three but not section four, that tells the writer something no page-view count can. It marks the exact spot where attention turned into value, or where it ran out.\n\nA writer who can see that kind of signal edits differently. They tighten the weak middle, move the strongest idea forward, and stop padding. Payment becomes feedback, and feedback is how most of us get better.',
      },
      {
        title: 'What changes for readers',
        body: 'Readers get something simple back: control. You read the opening for free, you decide whether to continue, and you pay for exactly what you used. There is no cancellation email to remember and no feeling of owing a writer you rarely read.\n\nIf the idea works, the best writing will be easy to find and easy to pay for, and the rest will not need a paywall to fail. That seems fair to me.',
      },
    ],
  },
];

export function seed(db: DB): void {
  const price = config.sectionPriceShannons.toString();
  db.transaction(() => {
    for (const p of PUBLISHERS) {
      db.prepare('INSERT OR IGNORE INTO users (id, email, display_name, created_at) VALUES (?, ?, ?, ?)').run(`user-${p.email.split('@')[0]}`, p.email, p.name, nowIso());
    }
    for (const c of CATEGORIES) {
      db.prepare('INSERT OR IGNORE INTO categories (id, name, chat_label) VALUES (?, ?, ?)').run(c.id, c.name, c.chat);
    }
    for (const piece of PIECES) {
      const pub = db.prepare('SELECT id FROM users WHERE email = ?').get(piece.publisherEmail) as { id: string };
      db.prepare('INSERT OR IGNORE INTO pieces (id, publisher_id, category_id, title, description, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(piece.id, pub.id, piece.category, piece.title, piece.description, nowIso());
      piece.sections.forEach((s, i) => {
        db.prepare('INSERT OR IGNORE INTO sections (id, piece_id, idx, title, body, price_shannons, is_free) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          `${piece.id}-s${i + 1}`,
          piece.id,
          i,
          s.title,
          s.body,
          i === 0 ? '0' : price,
          i === 0 ? 1 : 0,
        );
      });
    }
  })();
}

if (process.argv[1] && process.argv[1].endsWith('seed.ts')) {
  const db = openDb(config.dbPath);
  seed(db);
  console.log('Seeded.');
}
