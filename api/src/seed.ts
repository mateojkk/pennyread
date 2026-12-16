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
  { email: 'amara.okafor@pennyread.example', name: 'Amara Okafor' },
  { email: 'tunde.bakare@pennyread.example', name: 'Tunde Bakare' },
  { email: 'ife.adeyemi@pennyread.example', name: 'Ife Adeyemi' },
  { email: 'zainab.musa@pennyread.example', name: 'Zainab Musa' },
  { email: 'kofi.mensah@pennyread.example', name: 'Kofi Mensah' },
  { email: 'chidi.eze@pennyread.example', name: 'Chidi Eze' },
  { email: 'lola.martins@pennyread.example', name: 'Lola Martins' },
  { email: 'segun.alade@pennyread.example', name: 'Segun Alade' },
];

const CATEGORIES = [
  { id: 'academics', name: 'Academics', chat: 'Chat with a tutor' },
  { id: 'essays', name: 'Essays', chat: 'Chat with the author' },
  { id: 'business', name: 'Business', chat: 'Chat with the author' },
  { id: 'tech', name: 'Tech', chat: 'Chat with the author' },
  { id: 'history', name: 'History', chat: 'Chat with the historian' },
  { id: 'money', name: 'Money', chat: 'Chat with the author' },
  { id: 'football', name: 'Football', chat: 'Chat with the author' },
  { id: 'music', name: 'Music', chat: 'Chat with the author' },
  { id: 'startups', name: 'Startups', chat: 'Chat with the founder' },
  { id: 'digital-money', name: 'Digital Money', chat: 'Chat with the author' },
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
  {
    id: 'piece-mobile-money-kenya',
    publisherEmail: 'amara.okafor@pennyread.example',
    category: 'business',
    title: 'How Mobile Money Won in Kenya',
    description: 'How a phone-based money service grew from a small pilot into the way a whole country pays, and what other markets can learn from it.',
    sections: [
      {
        title: 'The problem it solved',
        body: `Before 2007, millions of Kenyans had a phone but no bank account. Sending money home meant handing cash to a bus driver or travelling yourself, and both were slow and risky.\n\nBanks stayed away from small customers because a tiny account cost almost as much to run as a large one. That left a huge gap, and gaps like that are where good businesses start.`,
      },
      {
        title: 'Agents, not branches',
        body: `M-Pesa did not build bank branches. It used shops. Anyone with a kiosk and a phone could become an agent who turned cash into phone balance and back again.\n\nThat put a place to deposit and withdraw within walking distance of almost everyone, at a tiny fraction of the cost of a branch. The product was really the network of people. The software just kept the records.`,
      },
      {
        title: 'Trust was the real product',
        body: `People only leave their money with someone they trust. Safaricom already had millions of phone customers and a name people knew, so the message was simple: your money is safe, and you can send it from a menu on any basic phone.\n\nNo smartphone, no app and no internet were needed. Early customers mostly sent money to family, and the habit spread by word of mouth, because every transfer introduced a new person to the service.`,
      },
      {
        title: 'What other markets can copy',
        body: `Three lessons travel well. Start with one painful job, such as sending money home, and do it better than anything else. Build on a network you already have instead of a new one. Make the first use so simple that nobody needs to be taught.\n\nThe same ideas apply to any business serving people the old system ignored, in Lagos as much as in Nairobi.`,
      },
    ],
  },
  {
    id: 'piece-pricing-small-shops',
    publisherEmail: 'kofi.mensah@pennyread.example',
    category: 'business',
    title: 'Pricing for Small Shops: Why Cheap Is a Trap',
    description: 'Why the lowest price is rarely the safest one, and how to price so your shop can actually grow.',
    sections: [
      {
        title: 'The race to the bottom',
        body: `New sellers usually set low prices because it feels safe. If I am cheaper, people will buy. The trouble is that a low price needs high volume to pay for the same rent, stock and time, and a small shop rarely has that volume.\n\nWorse, customers who come for the lowest price leave for the next lowest price.`,
      },
      {
        title: 'Know your real cost',
        body: `Add up everything it takes to sell one item: what you paid for it, packaging, delivery, a share of rent and data, your own time, and the items that never sell.\n\nMost small sellers skip half of these and find out later that their profit was an illusion. Your price has to cover the full cost before it can earn anything.`,
      },
      {
        title: 'Price on value, not on cost',
        body: `A customer does not care what the item cost you. They care what it does for them. A strong case that protects a phone worth two hundred thousand naira is worth more than the plastic in it.\n\nAsk what problem you solve, how fast, and what it would cost the customer to solve it another way. Then price near that answer.`,
      },
      {
        title: 'Raise prices without losing people',
        body: `Test before you commit. Raise the price a little on one product and watch it for two weeks. Offer a clear good, better and best choice, so people pick a level instead of arguing about one number.\n\nWhen you do raise prices, tell regular customers early and keep one affordable entry option. Most people accept a fair increase if it is explained and the quality stays the same.`,
      },
    ],
  },
  {
    id: 'piece-first-90-days',
    publisherEmail: 'amara.okafor@pennyread.example',
    category: 'business',
    title: 'From Side Hustle to Business: The First 90 Days',
    description: 'A plain plan for the first three months of turning something you sell on the side into a real business.',
    sections: [
      {
        title: 'Start by selling one thing',
        body: `Resist the urge to launch with ten products. Pick one offer, one type of customer and one way to reach them.\n\nA narrow start makes it obvious what is working. You can widen later. You cannot easily untangle a messy start.`,
      },
      {
        title: 'Get ten paying customers',
        body: `Not ten followers. Ten people who hand over money. Message people you know who have the problem you solve, offer it to them directly, and ask for honest feedback afterwards.\n\nTen real customers will teach you more than any plan, including the reasons people say no.`,
      },
      {
        title: 'Keep simple books',
        body: `Open a separate account for the business, even at the same bank as your personal one. Write down every sale and every expense the same day, in a notebook or a spreadsheet.\n\nOnce a week, look at what came in, what went out and what is left. Businesses rarely die from a lack of ideas. Many die from not knowing their numbers.`,
      },
      {
        title: 'Build a habit of sharing',
        body: `Share what you do every week: a result, a customer story, a lesson. A steady trickle builds trust faster than one big launch.\n\nBy day 90 you should know your best product, your best customer, your real costs and your next step. If you do, you have a business and not a hobby.`,
      },
    ],
  },
  {
    id: 'piece-how-internet-works',
    publisherEmail: 'tunde.bakare@pennyread.example',
    category: 'tech',
    title: 'How the Internet Actually Works',
    description: 'What really happens between tapping a link and seeing a page, explained without jargon.',
    sections: [
      {
        title: 'A very long chain of computers',
        body: `When you open a page, your phone does not talk to the website directly. It sends a request through your network provider, then through a chain of routers, each passing it one step closer to its destination, often across several countries.\n\nThe answer comes back the same way, usually in a fraction of a second.`,
      },
      {
        title: 'Cut into packets',
        body: `Data is chopped into small pieces called packets, each labelled with where it came from and where it is going. Packets from one message can take different routes and arrive out of order. Your device puts them back together and asks again for any that went missing.\n\nThis design is why the network keeps working when one link fails.`,
      },
      {
        title: 'Names and addresses',
        body: `Every machine has a numeric address, but people remember names. A system called DNS works like a phone book, turning a name such as example.com into the numbers routers need.\n\nWhen DNS breaks, sites seem to vanish even though they are fine, which is why some outages look more dramatic than they are.`,
      },
      {
        title: 'Cables under the sea',
        body: `Most traffic between continents does not go through satellites. It travels through cables lying on the ocean floor, each about as thick as a garden hose, owned by large companies and groups of providers.\n\nWhen a cable is cut by a ship anchor or an earthquake, whole regions slow down until repair ships fix it.`,
      },
    ],
  },
  {
    id: 'piece-ai-without-hype',
    publisherEmail: 'tunde.bakare@pennyread.example',
    category: 'tech',
    title: 'AI Without the Hype: What It Can and Cannot Do',
    description: 'A level-headed guide to using AI assistants well, and to knowing when not to trust them.',
    sections: [
      {
        title: 'What a language model is',
        body: `A language model is a program trained on huge amounts of text to predict which word is likely to come next. Do that billions of times and it picks up grammar, facts, styles and patterns of reasoning.\n\nIt does not look things up unless it is connected to a search tool, and it does not know what it does not know.`,
      },
      {
        title: 'Where it helps',
        body: `It is strong at drafting, summarising, translating, explaining a topic in simpler words and writing first versions of code.\n\nUse it as a fast assistant that never gets tired and you save real time on work that is slow but not hard.`,
      },
      {
        title: 'Where it fails',
        body: `It can state wrong things in a confident voice. It can invent a source, a quote or a number. It struggles when the answer needs exact arithmetic, today's news, or private facts it was never given.\n\nThe danger is not that it is often wrong. It is that it is wrong in a way that sounds right.`,
      },
      {
        title: 'A simple rule of use',
        body: `Let it draft, but you decide. Ask it to show its reasoning, check anything that matters against a trusted source, and never paste in private information you would not tell a stranger.\n\nTreated like a bright intern, it is very useful. Treated like an oracle, it will eventually embarrass you.`,
      },
    ],
  },
  {
    id: 'piece-account-safety',
    publisherEmail: 'kofi.mensah@pennyread.example',
    category: 'tech',
    title: 'Account Safety That Actually Works',
    description: 'Three habits that stop most account break-ins, none of which need technical skill.',
    sections: [
      {
        title: 'Why accounts get taken',
        body: `Most break-ins are not clever hacking. People reuse the same password everywhere, one site leaks it, and criminals try that password on email, banks and social media.\n\nAnother common route is a message that looks real and asks you to log in. Fixing these two habits stops most of the damage.`,
      },
      {
        title: 'One password per site',
        body: `You cannot remember dozens of strong passwords, so do not try. Use a password manager, which keeps them for you behind one strong password, and let it create long random ones.\n\nIf that feels like too much, at least make the password for your email unique, since email can reset everything else.`,
      },
      {
        title: 'Turn on a second step',
        body: `Two-step login asks for a code or an approval on your phone as well as the password. Even when a password leaks, the thief cannot get in.\n\nPrefer an authenticator app or a security key over text messages, because phone numbers can be taken over.`,
      },
      {
        title: 'Spot the trick',
        body: `Slow down when a message creates urgency: your account will close, you won a prize, your boss needs gift cards now. Do not tap the link. Open the app or type the address yourself.\n\nReal companies never ask for your password or for a code they just sent you. If you think you gave something away, change the password at once and tell the service.`,
      },
    ],
  },
  {
    id: 'piece-printing-press',
    publisherEmail: 'ife.adeyemi@pennyread.example',
    category: 'history',
    title: 'The Printing Press and the Spread of Ideas',
    description: 'How a machine for copying pages changed who could read, argue and be heard.',
    sections: [
      {
        title: 'Books before the press',
        body: `Before the middle of the fifteenth century, every book in Europe was copied by hand, usually by monks. One Bible could take a scribe years, so books were rare and costly, and reading belonged mostly to the church and the rich.`,
      },
      {
        title: 'Gutenberg\'s trick',
        body: `Around 1450 in Mainz, Johannes Gutenberg combined several existing ideas: movable metal letters, oil-based ink and a screw press adapted from wine making. Letters could be arranged into a page, printed many times, then rearranged for the next page.\n\nMovable metal type had been used in Korea earlier, but it was in Europe that the whole system took off. Printed Bibles appeared by the mid-1450s.`,
      },
      {
        title: 'Ideas travel faster',
        body: `Within decades, presses spread across Europe's cities. When Martin Luther published his criticisms of the church in 1517, printers copied and spread them across German lands within weeks.\n\nPamphlets, maps and scientific work moved the same way, and scholars in different countries could finally read the same text and argue about it.`,
      },
      {
        title: 'What it teaches today',
        body: `Every cheaper way to share information has brought both progress and panic. The press spread science and also rumour. It gave the powerful new tools and the powerless new voices.\n\nThe lesson for the age of phones and social media is that the tool is rarely the whole story. Who can use it, and what they choose to say, matters more.`,
      },
    ],
  },
  {
    id: 'piece-mali-empire',
    publisherEmail: 'ife.adeyemi@pennyread.example',
    category: 'history',
    title: 'The Mali Empire: Gold, Learning and Power',
    description: 'How a West African empire grew rich on trade, put its capital on the world map, and why it faded.',
    sections: [
      {
        title: 'How it began',
        body: `Around 1235, Sundiata Keita led a coalition that defeated the Sosso king at the battle of Kirina and founded the Mali Empire in West Africa.\n\nIt grew from the upper Niger region and came to control some of the richest trade routes in the world.`,
      },
      {
        title: 'Where the wealth came from',
        body: `Mali sat between the gold fields to the south and the Saharan salt trade to the north, and it taxed the goods passing between them. Caravans carried gold, salt, cloth and copper across the desert.\n\nControlling the routes gave the rulers a steady income without having to dig every ounce of gold themselves.`,
      },
      {
        title: 'Mansa Musa\'s journey',
        body: `In 1324 the emperor Mansa Musa travelled to Mecca on pilgrimage with a very large caravan. He gave away so much gold along the way, especially in Cairo, that writers said its value fell there for years.\n\nThe journey put Mali on maps in Europe and the Middle East, and it drew scholars and builders back to his capital.`,
      },
      {
        title: 'Timbuktu and the decline',
        body: `Timbuktu became a centre of learning, with mosques, libraries and thousands of manuscripts. From the 1400s the empire weakened through rival claims to the throne and the rise of the Songhai Empire to the east, which took over much of its land, including Timbuktu, by the late 1460s.\n\nMali shows how powerful a trade route can be, and how risky it is to build everything on one.`,
      },
    ],
  },
  {
    id: 'piece-money-across-borders',
    publisherEmail: 'zainab.musa@pennyread.example',
    category: 'money',
    title: 'How Money Moves Across Borders',
    description: 'Why sending money abroad costs more than it should, and how to keep more of it.',
    sections: [
      {
        title: 'Why it is slow and costly',
        body: `Sending money abroad is not one step. Your bank hands it to another bank, which may hand it to another, and each link checks the payment and may take a cut.\n\nOn top of the visible charge there is often a quiet one hidden in the exchange rate. That is why a small transfer can lose a surprising share on the way.`,
      },
      {
        title: 'Read the real cost',
        body: `Compare the amount that arrives, not the advertised charge. Ask three questions: how much will the receiver actually get in their own currency, how long will it take, and what happens if something goes wrong?\n\nCompare the rate you are offered with the mid-market rate you can find on a search engine. The gap is the hidden charge.`,
      },
      {
        title: 'Why it matters so much',
        body: `Families in many countries depend on money sent by relatives abroad. For some countries it is a larger inflow than foreign aid or investment.\n\nBecause senders often earn little themselves, saving two or three percent on each transfer adds up over a year to real groceries and school books. Global averages for sending small amounts have usually stayed well above the three percent goal that international bodies have set.`,
      },
      {
        title: 'What is getting better',
        body: `Faster payment networks and mobile money are shrinking delays, and more providers compete on price.\n\nBefore you send, check two or three options, send larger amounts less often when the charge is a fixed amount, and use only licensed, regulated providers.`,
      },
    ],
  },
  {
    id: 'piece-saving-irregular-income',
    publisherEmail: 'zainab.musa@pennyread.example',
    category: 'money',
    title: 'Saving When Your Income Is Irregular',
    description: 'A simple system for freelancers, traders and gig workers whose earnings swing from month to month.',
    sections: [
      {
        title: 'The problem',
        body: `Freelancers, traders and gig workers earn in lumps: a great month, then almost nothing. Standard advice such as save ten percent of your salary assumes a steady paycheck.\n\nWith uneven income, the real risk is spending a good month as if every month will be one.`,
      },
      {
        title: 'Pay yourself a salary',
        body: `Put all your income into one account and pay yourself a fixed amount on a fixed day, based on your lowest normal month. In good months the extra stays in the account. In lean months the account tops you up.\n\nYou get the calm of a paycheck out of your own unsteady money.`,
      },
      {
        title: 'Build the buffer first',
        body: `Before investing or chasing other goals, build a buffer worth three months of basic spending: rent, food, transport and data. Add to it whenever a good month leaves extra.\n\nA buffer turns a bad month from an emergency into an inconvenience. Keep it easy to reach, but not in the account you spend from every day.`,
      },
      {
        title: 'Set aside tax and surprises',
        body: `If you owe tax or other bills, move that share into a separate pot the day you are paid, before you can spend it. Then split what is left: bills, buffer, personal spending.\n\nReview once a month. The goal is not perfect discipline. It is a system that still works when you forget.`,
      },
    ],
  },
  {
    id: 'piece-football-transfers',
    publisherEmail: 'chidi.eze@pennyread.example',
    category: 'football',
    title: 'How Football Transfers Really Work',
    description: 'Contracts, loans, release clauses and agents: what actually happens when a player changes clubs.',
    sections: [
      {
        title: 'A contract is the whole game',
        body: `A player belongs to the club he has a contract with, not to himself. If the club does not want to sell, he stays, whatever the headlines say. A new club must agree a price with the old one, then agree personal terms with the player.\n\nThat is why transfer stories take weeks: there are always two negotiations running at once.`,
      },
      {
        title: 'Why running out of contract is powerful',
        body: `Once a contract ends, the player is free to join anyone and the old club gets nothing. A 1995 European court ruling, known as the Bosman case, made this the rule across Europe.\n\nSo clubs try to renew stars early, or sell them in their last year, when they still have value. A player who refuses to extend his deal is quietly telling his club that the clock is on his side.`,
      },
      {
        title: 'Loans, clauses and agents',
        body: `A loan lets a club use a player for a season while another club keeps the contract. It is common for young players who need games. Some loans include an option to buy at a set price.\n\nA release clause sets a price at which a player can leave if any club pays it. Agents earn a share of deals for arranging them, which is why they love moves and rarely love loyalty.`,
      },
      {
        title: 'Why a big price is not always a big mistake',
        body: `A club spreads the price over the length of the contract, so a large sum is booked as a smaller yearly cost. That makes long contracts attractive for buyers.\n\nThe real test is what the player brings: goals, shirt sales, a later resale. Judge a signing after two seasons, not on deadline day.`,
      },
    ],
  },
  {
    id: 'piece-tactics-plain-english',
    publisherEmail: 'chidi.eze@pennyread.example',
    category: 'football',
    title: 'Football Tactics in Plain English',
    description: 'Pressing, low blocks and offside explained so you can follow the pundits, and sometimes beat them.',
    sections: [
      {
        title: 'Offside, once and for all',
        body: `A player is offside if, when a teammate plays the ball forward, he is in the opposing half and closer to the goal line than both the ball and the second-last defender. Being offside is only punished if he then takes part in the play.\n\nThe defending line steps up together to catch attackers out, which is why timing matters more than speed.`,
      },
      {
        title: 'The high press',
        body: `Pressing means chasing the ball the moment it is lost, high up the pitch, so the other team has no time to think. Done well, the ball is won close to goal and a chance follows within seconds.\n\nIt is tiring, so teams that press need fit players, a compact shape and substitutes who keep the energy up.`,
      },
      {
        title: 'The low block',
        body: `The opposite plan is to sit deep, keep two tight lines of players and leave little space behind or between them. The team gives the ball away on purpose and hits back quickly when it wins it.\n\nIt looks passive but takes discipline. Weaker teams use it to frustrate stronger ones, and strong teams use it to protect a lead.`,
      },
      {
        title: 'How to watch a match like an analyst',
        body: `Stop following the ball for a few minutes and watch the shape instead. How far apart are the lines? Who stays back when the team attacks? Where do the wingers stand when the other side has the ball?\n\nA tactic is a set of choices about space. Once you spot those choices, matches become much more interesting.`,
      },
    ],
  },
  {
    id: 'piece-artists-get-paid',
    publisherEmail: 'lola.martins@pennyread.example',
    category: 'music',
    title: 'How Artists Actually Get Paid',
    description: 'Where the money from a song goes, and why streams are only part of a musician\'s income.',
    sections: [
      {
        title: 'Two rights in every song',
        body: `Every recorded song has two separate rights. The recording, called the master, belongs to whoever paid for it, often the artist or the label. The composition, meaning the melody and words, belongs to the writers and their publisher.\n\nWhen a song plays, both owners are paid. Many young artists only learn about the second one years later.`,
      },
      {
        title: 'What a stream pays',
        body: `Streaming services pay a tiny amount per play, usually well under a cent, and the rate differs by platform and country. That money is split between the platform, the distributor or label, and then the artist.\n\nSo a song needs a huge number of plays to earn a living wage, and the share that reaches the artist depends mostly on the deal they signed.`,
      },
      {
        title: 'Deals that matter',
        body: `A label usually pays for recording and promotion and takes a large share of income in return, sometimes owning the master for years. A distributor only delivers songs to the apps for a small cut, so the artist keeps ownership.\n\nNeither is wrong. The question is what you need most: money now, or control later. Read every contract slowly, and ask a lawyer before you sign.`,
      },
      {
        title: 'Where the real money often is',
        body: `For many musicians, live shows, brand deals, merchandise and direct support from fans pay more than streams. Fans who feel close to an artist will pay for a ticket, a shirt or an early listen.\n\nThat is why artists build their own audience instead of waiting for a platform to find them. Songs bring people in, and the relationship earns the income.`,
      },
    ],
  },
  {
    id: 'piece-why-startups-fail',
    publisherEmail: 'segun.alade@pennyread.example',
    category: 'startups',
    title: 'Why Most Startups Fail, and How to Dodge the Common Traps',
    description: 'The four mistakes that sink young companies, in plain words, with a habit to guard against each.',
    sections: [
      {
        title: 'Building something nobody needs',
        body: `When founders look back on failed companies, the most common reason is that there was not enough demand for the product. The team fell in love with an idea and built it for months before asking a customer.\n\nThe fix is to talk to people who have the problem before you build, and to ask them to pay early. Interest is cheap. Payment is proof.`,
      },
      {
        title: 'Running out of money',
        body: `Even good ideas die when cash runs out before the business works. Founders often plan for the best case, so a delay of a few months becomes fatal.\n\nKnow how many months of cash you have and review it monthly. Spend slowly at first, and start raising money or cutting costs while you still have six months left, not six weeks.`,
      },
      {
        title: 'Trouble between founders',
        body: `Many teams break up over unclear roles, unequal effort or unspoken expectations about money and time. Friends start companies together and find out too late that they want different things.\n\nAgree early on who decides what, how ownership is split, and what happens if someone leaves. Put it in writing while everyone is still friends.`,
      },
      {
        title: 'Growing too fast',
        body: `Hiring many people and spending heavily before the product is proven turns a small problem into a large one. Fast growth multiplies whatever is already there, including mistakes.\n\nGrow only as quickly as customers keep coming back. If people stay and recommend you, add fuel. If they leave, fix that first.`,
      },
    ],
  },
  {
    id: 'piece-bitcoin-plain-english',
    publisherEmail: 'tunde.bakare@pennyread.example',
    category: 'digital-money',
    title: 'Bitcoin in Plain English',
    description: 'What Bitcoin is, why it was invented, and what its supporters and critics each get right.',
    sections: [
      {
        title: 'The idea',
        body: `In 2008 a person or group using the name Satoshi Nakamoto published a short paper describing money that works without a bank in the middle. The network started in January 2009.\n\nThe goal was simple: let two people send value to each other over the internet, with no company approving each payment.`,
      },
      {
        title: 'A shared notebook',
        body: `Instead of one bank keeping the records, thousands of computers keep identical copies of a single ledger. This ledger is called a blockchain because payments are grouped into blocks that are chained one after the other.\n\nTo cheat, you would have to change the record on most of those computers at once, which is extremely hard.`,
      },
      {
        title: 'Why only 21 million',
        body: `Bitcoin has a fixed limit of 21 million coins, written into its rules. New coins are created slowly, as a reward to the computers that keep the ledger honest, and that reward shrinks over time.\n\nSupporters say the limit protects against the kind of printing that causes inflation. Critics reply that a fixed supply makes the price swing wildly.`,
      },
      {
        title: 'What to believe',
        body: `Bitcoin has real strengths: it works across borders, needs no permission and is hard to censor. It also has real weaknesses: the price is volatile, payments can be slow and costly at busy times, and mistakes cannot be reversed.\n\nTreat anyone promising easy riches with suspicion, and never put in money you cannot afford to lose.`,
      },
    ],
  },
  {
    id: 'piece-tiny-payments',
    publisherEmail: 'zainab.musa@pennyread.example',
    category: 'digital-money',
    title: 'Why Tiny Online Payments Were Impossible, and How They Became Possible',
    description: 'Why paying a few cents for a paragraph never worked, and the payment idea that changes it.',
    sections: [
      {
        title: 'The minimum problem',
        body: `Card payments carry a fixed charge on each payment plus a percentage. For a large purchase this is small. For a payment of a few cents, the charge can be bigger than the payment itself.\n\nThat is why websites sell monthly subscriptions or show ads, and why paying a small amount for one article never really took off.`,
      },
      {
        title: 'Open a tab, settle later',
        body: `A payment channel works like a bar tab. Two parties put money aside once, then pass signed updates back and forth to track who owes what. Nothing is recorded on the shared ledger until the tab is closed.\n\nBecause the updates only travel between the two sides, they are instant and almost free.`,
      },
      {
        title: 'Networks of channels',
        body: `You do not need a channel with everyone. If you have one with a friend, and your friend has one with a shop, a payment can hop through your friend to reach the shop. Each hop only passes the payment along.\n\nThis is how a network of channels can connect millions of people, much as the internet connects networks of computers.`,
      },
      {
        title: 'What it unlocks',
        body: `When payments cost almost nothing and arrive in seconds, new things become possible: paying per page, per minute of a call, or per answer from an expert.\n\nIt also helps people who send small amounts across borders, since the smaller the payment, the more the old system took. This is the idea behind paying only for what you read.`,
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
