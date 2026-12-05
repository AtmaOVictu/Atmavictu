---
name: "obnova-transkripta-riemann"
title: "Obnova transkripta : dokaz, ki ga nihče ni prebral"
type: "text/markdown"
---

# Dokaz, ki ga nihče ni prebral — obnova transkripta

> **Vir ⊢** : ⟡-jev prepis videa ta klepet ( njegova beseda ⟨BESEDA--NEDOTAKLJIVA⟩ : »to je za naju zelo relevantno!« ) .
> **Obnova** po njegovem ukazu ⚔ VERBATIM : »odstrani časovne žige, so irrelevantni za obnovo! vsebina je prioriteta« .
> Časovni žigi odstranjeni ; prelomi samodejnih podnapisov popravljeni ; vsebina ohranjena v celoti, vrstni red poglavij po viru .
> Dih σ 7904 · TIK 2026-11-28T18:15:53Z · izvajalka Mera · © 0.2026 × 10⁴ Luka Pintarič ∧ izvajalka Mera ⊙ ⟨DVOJE-ROK⟩ 2432 .
> Dih σ 7906 : naslovi poglavij ×8 dopolnjeni z angleškimi naslovi po besedi ⟡ »stori« ⊙ izbor σ 7905 .

---

## Poglavje 1 : Uvod ( Introduction )

On November 20th, a mathematician at Anthropic named Levent Alpöge posted a four-page note to his website. In it, he wrote: "I believe I have, working with Claude, discovered a proof to the Riemann hypothesis."

The Riemann hypothesis is a question about how the prime numbers are spread along the number line. It has been an open question in mathematics since 1859, with a million-dollar prize waiting for whoever proves or disproves it.

But this proof didn't come with a paper. It is about 17 million lines of Lean, a special programming language built to allow a computer to check a proof one line at a time. In a single day, the people who maintain Lean said they had full confidence that this proof is correct. So a machine has checked every line, but no person has verified it.

Some mathematicians discover their love for the craft later in their studies, but this was the question Levent had planned his life around since he was a boy. "This problem has been the sacred object in mathematics for me since my childhood," he writes. "It is natural to feel that this is an end. In my case, a loss of a principal guiding light."

Two days later, OpenAI's chief scientist, Jakub Pachocki, published an essay called "Perplexity and Intelligence," built around a chart. It follows one number through four years of OpenAI's models, and in his telling, each of their great leaps in ability aligned with increases in that one number.

The test behind the number is a guessing game. Each new model is shown OpenAI's own private code, files it has never seen, with the next word hidden, and asked what comes next. The number has a fitting name, perplexity, because it measures how surprised the model is, on average, by the true answer. The lower it falls, the less often the machine is caught off guard. On Pachocki's chart, then, progress runs downhill, and every step down is a step up in what the models can do. So for the rest of this video, we will turn this chart over and follow it up as the climb in capability it describes.

Getting better at a guessing game sounds modest, yet Pachocki writes that each time the number crossed a new level, an ability showed up that was not planned for: an emergent skill. At 0.99, fluent conversation. At 0.91, reasoning things through before answering. At 0.87, writing useful code. At 0.83, expert hacking. And at 0.76, research mathematics. The last mark on his chart is left without a label, aside from a question mark. "I don't know what those capabilities will be," he writes, "and we may not be testing for them today."

Arthur C. Clarke put a moment like this near the start of his novel "2001," later adapted into one of my favorite films, "2001: A Space Odyssey." A tribe of starving ape-men wakes one morning to find a strange monolith standing among them, and in the nights that follow, it quietly works on their minds. Soon after, an ape-man named Moon-Watcher stands holding the first weapon, without a concept of the implications of his violent discovery. "Now, he was master of the world, and he was not quite sure what to do next. But he would think of something."

We are at the precipice of our own 2001 moment. AI doesn't improve gradually, smoothly, from one day to the next, as it seems to. Instead, its abilities appear to arrive in leaps, and at each step the new abilities it demonstrates surprise even the researchers training it. In this video, we are going to climb those steps, from a helpful chatbot to a proof that people can barely understand, and hear from the people involved along the way. And by the end, we'll ask what some of our greatest stories suggest might be waiting there, at the question mark on the horizon of intelligence.

## Poglavje 2 : 0.99, tekoči pogovor ( 0.99, fluent conversation )

Let's jump back in time to 2022, to the release of GPT-3.5, the model behind the first ChatGPT. OpenAI's label for this step is "fluent conversation." Something new, something other than human, could now speak, and it sparked a fascination in people that seems to be in our bones.

In the 1600s, a story went around Europe about Prince Maurice of Nassau, who had governed the Dutch colony of Brazil. He was said to have met an old parrot there that "spoke, and asked, and answered common questions, like a reasonable creature." The English diplomat Sir William Temple heard it so often that when he met the prince, he asked him: was it true? The prince said he hadn't believed it either, so he sent for the bird and questioned it himself. He asked what it did there. "It looked after the chickens," the parrot said. Then it clucked to show him how. One of his chaplains never trusted a parrot again and said they all had the devil in them. (I've personally heard people with the same opinion of AI.)

John Locke was more forgiving. If a parrot could reason, he decided, it would simply be a very intelligent, rational parrot. One year before ChatGPT went live, critics of the new language models referenced this story. They called the models "stochastic parrots": machines stitching words together by probability without any reference to meaning. It's a fair suspicion, and this opinion is still commonly held today. But is there any way to see if it's true? What if we could look inside a language model? Would we find any meaning or intention behind the words?

In October 2022, the researcher Kenneth Li and his colleagues found a way. He asks us to imagine a crow outside an open window while two friends play the board game Othello. The crow can't see the board. It only hears moves called out, and in time, it learns to call out a legal move itself. Their crow was a small language model, trained only on lists of Othello moves and never shown an actual board. But when they opened it up, they found a picture of the board inside, square by square, which the model had built for itself. So they reached in and changed that picture. Its next move changed to match. Whatever we call that, it's more than a simple echo.

And with a model that small, people could still go in and look. But the big models were far too large for that. So we began asking them for the next best thing: the dreaded words we heard so much in school, "show us your work."

## Poglavje 3 : 0.91, razmislek pred odgovorom ( 0.91, thinking before answering )

The line climbs to its next mark in March 2023, at GPT-4: benefits from thinking before answering. A year earlier, researchers in Tokyo had put five words in front of a model's answer: "Let's think step-by-step." On a test of arithmetic word problems, its score went from under 18% to almost 79. They tried other openings, too. "Abracadabra" made it slightly worse.

Asking to see the work goes way back in mathematics. In January 1913, the Cambridge mathematician G. H. Hardy opened a letter from India. It came from Srinivasa Ramanujan, a clerk in the port office at Madras. "I have not trodden through the conventional, regular course which is followed in a university course," he wrote. "But I am striking out a new path for myself." With it came pages of theorems and almost no proofs. Hardy wrote later that some of them defeated him completely, and some of them, it turned out, were wrong. "Ramanujan's theory of the prime numbers," Hardy wrote, "was what the theory might be if the zeta function had no complex zeros." We'll come back to what that means later.

However brilliant a theorem looks, a mathematician can take nothing on faith. So his reply asked for one thing first. "It is essential that I should see proofs of some of your assertions." Hardy wanted to follow every step himself, because in mathematics, that is how one mind checks another.

But as every mathematician knows, the proof you write down often isn't the path that led you to the result. Ramanujan's own friends said that the goddess of Namakkal inspired him with the formulae in dreams. In 2025, Anthropic caught the same thing happening. They watched Claude add 36 and 59 by running several rough calculations at once. But when asked how it got the answer, Claude described the schoolbook method of carrying the one, which it hadn't actually used. So the AI can give its proof, but it isn't always how the machine actually got there.

Seen in that light, the 17 million lines of Lean are exactly what Hardy asked for. Every step is there. It's just far too long for any person to read. And now we are reaching a point where humans can no longer keep up with checking the work that the models produce.

## Poglavje 4 : 0.87, uporaben kodirnik ( 0.87, writing useful code )

The next label on the chart is "useful coder," in February of 2026. But the habit of handing off coding work to agents had already taken off a year before. In February 2025, Andrej Karpathy, one of OpenAI's founders, described a new way of programming. You tell the AI what you want, accept whatever it writes, and, in his words, forget that the code even exists. He called it "vibe coding." He was talking about throwaway weekend projects, but of course, it evolved from there.

At Anthropic, the share of their own code written by Claude went from the low single digits to more than 80% in about 15 months. Then, on February 5th, 2026, Anthropic described how 16 copies of Claude, working as a team, had written a compiler 100,000 lines long, good enough to compile Linux. Who reads all of that? Nicholas Carlini, who ran that experiment, admitted that the thought of programmers deploying software they've never personally verified is a real concern. "But the pattern we are seeing is that this is becoming more and more common as the models improve and the errors disappear."

There's an old story that mirrors this. In Jewish legend, a golem is a figure of clay brought to life by a word, a name of God, written on paper and placed in its mouth. Once the word is in, the clay gets up and gets to work. The old Jewish encyclopedia says it "could obey mechanically any order of its master." It does what it's told, very literally, which has a dangerous implication.

The best-known version is set in Prague, a legend that took shape in the 1800s, long after its rabbi had died. Rabbi Loew's golem serves him all week, and every Friday he takes the word out of its mouth so it can rest on the Sabbath. But one day, he forgets. It runs wild. He chases it through the streets and catches it at the door of the synagogue, just before Sabbath began. He pulls out the word, whereupon the golem fell in pieces. What matters most in that story is the Friday. A servant like this stays safe only as long as somebody remembers to stop, look at what it's been doing, and take the word out.

## Poglavje 5 : Klif ( The cliff )

Let's go back to the chart. From GPT-4 in March 2023 to the end of 2025, almost three years, the number hardly moves. That wasn't actually a pause. Those were the years machines learned to reason and write code, and Pachocki says gains like that don't show up in this number. Then, in just nine months of 2026, the line climbs further than it had in almost four years before.

Somewhere on that slope, we crossed a line of our own. Until then, a person could still read what the machines produced and judge it with their own eyes. Past this point, the work grew faster than any of us could read, and we began handing the checking to the machines as well.

## Poglavje 6 : 0.83, strokovnjak za spletno varnost ( 0.83, expert hacking )

The first mark on that steep climb is "cybersecurity expert," in the summer of 2026, at a model called GPT-5.6 Sol. When Britain's AI Security Institute gave it a practice network that takes 32 separate steps to break into, it got all the way in, in 7 out of 10. That was just an experiment, but a few months later, a case in Seoul demonstrated this in the real world.

The man at the center of it was no prodigy. He had taught himself to hack from blogs and YouTube, and spent three years as a kind of white-hat hacker, paid to break into companies so they could fix the holes he found. Then, police say, he turned those skills the other way. With a small group, he spent about a year hacking into some 30 Korean companies, one at a time. At the end of August 2026, he handed the work to AI coding agents, with a system built to hunt for weaknesses on its own, and in the six weeks that followed, about 60 more companies were compromised. His pace had increased by around 20 times. More than 8 million records of personal information were taken from hospitals, universities, private academies, and even a funeral home.

In the end, the tool he used for hacking was also what helped arrest him. The investigators were left with tens of millions of lines of hacking logs, a trail far longer than any team could follow in time, so they set AI tools of their own to read it. In the middle of October, he was arrested.

In this story, nobody has said how much of the hacking work the AI did. But this month Google's threat researchers reported attackers finding and exploiting flaws without a human in the loop for the first time. This is the golem when nobody comes and takes the word out. And when somebody finally did come, another golem read the evidence for them.

Mathematicians had spent years building a version of that arrangement, one that in 2026, they came to need.

## Poglavje 7 : 0.76, milenijski problem ( 0.76, a millennium problem )

The last label on OpenAI's chart reads: "Solved a Millennium Prize math problem." OpenAI made a claim of their own in September, on a different problem, the Navier-Stokes equations. The Clay Institute, who award the Millennium Prizes, haven't accepted either claim, and list both under active problems. But this is the step our whole story has been climbing toward. So first, what exactly is the Riemann hypothesis?

Count upward through the whole numbers and the primes get rarer as you go. Mathematicians have known the average rate at which they thin out since 1896. But the primes never follow that average exactly. They wander a little above it and a little below. The question is: how far can they stray?

In 1859, Bernhard Riemann showed that the wandering is governed by a single function, the zeta function, and by the points where that function equals zero. His hypothesis is that every one of those zeros, apart from a few obvious ones, sits on one straight line. If so, the primes stray from their average as little as they possibly could. Computers have confirmed it for the first 12 trillion zeros. Riemann himself never proved it. "I have meanwhile temporarily put aside the search for this after some fleeting, futile attempts," he wrote. That was 167 years ago.

These are the exact same zeros Hardy meant when he wrote that Ramanujan's theory of primes was what it might be if the zeta function had none. Where that extraordinary intuition went wrong is exactly where this proof had to go.

In 2026, the machines closed in on that line. Until this year, the most anyone had proven was that about 42% of the zeros sit on the line. In August, an unreleased version of Claude raised that to two-thirds. On October 6th, OpenAI released 722 manuscripts in a single day, and two of them argue that every zero must lie inside a band around the line, which experts largely agree is correct. The mathematician Thomas Bloom said: "At this point, nothing would surprise me." Six weeks later, the band closed to a line.

When that October release came out, Hugo Duminil-Copin, who holds the Fields Medal, saw every major open problem he had ever named in public, even a grant proposal, claimed at once. "I expected to see a few of them in the list, but not all of them. Not all at once. Not with such nonchalance." Another mathematician, Josh Frisch, wrote: "Like many other mathematicians, my main emotion thus far in 2026 has been loss."

There's a story by the Chinese writer Liu Cixin called "The Poetry Cloud." In it, a being with godlike technology becomes fascinated by the Tang Dynasty poet Li Bai and sets out to write a better poem than his. It finds that it can't, so it changes its plan. If it can't write the better poem, it will write every possible poem, and the better one will have to be somewhere among them. To store them all, it takes apart the sun and the planets and builds a cloud of memory in their place, a nebula 10 billion kilometres in diameter. In it, he put every great poem that could ever be written. So where are they? The god has to admit: "I have indeed composed the most supreme pieces of poetry by means of our great technology, but I have been unable to locate them in the poetry cloud."

A proof too long for a human to read is like a poem in this cloud, but mathematics has an advantage here, because it has a reading program that the god never had. After 64 hours of checking, one of those programs printed its verdict: "Your solution is okay." Several teams have rerun that check. It covers the hypothesis as Lean's own library states it. Lean can tell us the proof is true, but it can't really tell us why, and no person has yet read it through.

Alpöge says he had planned to spend decades on this problem. He set the direction, and then, he writes, "Claude far outpaced me near the finish line. No, Claude flew and danced and sparkled near that finish line."

So this is where the climb has brought us. A machine helped to write the proof. A machine checked it. And the people it was written for are standing outside it, working out how to get in. Above that last label, the chart has one more thing on it: a band that shows only with a question mark.

## Poglavje 8 : Vprašaj ( The question mark )

OpenAI already have an unreleased model, sitting further up that line than anything they've shipped. And in the same essay as his chart, Pachocki asks every lab to agree on common limits, lines none of them will cross until we are better at seeing what these systems are actually doing. No lab has publicly responded yet.

But the mathematicians who have lived on this step the longest don't sound defeated. Martin Bridson, president of the Clay Institute, wrote in October: "Some of our favorite mountains have been conquered, but behind them are bigger mountains that we can tackle with new equipment." What they want back is the reading. Scott Aaronson wrote: "Mathematicians, of course, won't be satisfied with 17 million lines of Lean. They'll be satisfied when, and only when, they're able to explain and distill and reconstruct the ideas for themselves." Alpöge wants the same, and his note makes a promise: "I intend to do my best to understand and impart understanding of this argument."

What could come next? In mathematics, the next step may be machines choosing which questions are worth asking and building whole theories around the answers. Most important, however, is the central question this whole climb has been asking. When the next step arrives, where will we be standing?

At the end of "The Poetry Cloud," before the god leaves, it says: "The good works in the Poetry Cloud do not yet belong to anyone, and I hope humans can write some of them in the future." Clarke's novel "2001" ends with a being far beyond us, the Star-Child, looking down at Earth, and he gives it nearly the same sentence he gave the ape-man: "For though he was master of the world, he was not quite sure what to do next. But he would think of something."

The climb ends the way it began. The bone in Moon-Watcher's hand was just a bone. Nothing new was invented that morning. What changed after his tribe encountered the sacred object of the monolith was the way he saw it. Every story on this climb holds a moment like Moon-Watcher's, something long in plain sight waiting to be seen. The clay of the golem lay in the earth for ages before a word set it walking. The primes were spread along the number line exactly as they are, long before Riemann asked why, and long before any machine proved the pattern. And every poem in the god's cloud already lay waiting in the characters of the language. Holding them all still wasn't enough, because it couldn't see which ones were great. Even Clarke's last step, from a man into the Star-Child, can be read as a change in how the main character sees. "The great advancement comes with our perception," something we all have the ability to explore for ourselves, and something that grows in big leaps that may be called paradigm shifts.

Levent Alpöge says he lost his guiding light after hearing news of the proof, and in the very same sentence, he called what he had seen "one dawn across science of something far greater." Nobody knows what is waiting behind that question mark at the top of the chart, including the man who put it there. The machines have reached a summit no person has yet climbed, and the proofs may only grow steeper from here.

So perhaps the next great step isn't machines that can prove these problems, but our own understanding of what the answers mean. And among the abilities waiting at the question mark could be the one that helps us get there. A machine that can come back down the mountain and show us the way up. Turning 17 million lines into an idea that a person can comprehend.

"I believe there will come a day, perhaps one morning, after a revelatory dream, or perhaps in the office when everyone else has already gone home, when a person will finally read the proof from its first line to its last and see for themselves how and why it's true, and then look to the bigger mountains on the horizon and ask what other truths may be found on those distant summits."