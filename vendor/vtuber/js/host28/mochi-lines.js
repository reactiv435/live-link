// SHOW 3.1 MOCHI CHATTER: the line bank the Show Director draws from (js/host28/show-director.js, moment 'chatter').
// 60 short lines a Mochi blurts "out of nowhere". Register: cheeky, roast-y, absurd.
// HOUSE RULES for every line here (TikTok LIVE moderation applies to the whole picture):
//   no slurs · nothing sexual about real people · never a viewer's name · nothing aimed at a protected group ·
//   no self-harm jokes · no gift begging · no promise of a reward, a grade or a queue place.
// spice 1 = cute and silly · 2 = cheeky roast (the default ceiling, "Mild-plus") · 3 = rude-ish roast (the owner's call).
// {host} is replaced by "the host" (never a real name). Add lines freely: keep them under 70 characters.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api; else root.RVMochiLines = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const L = (spice, text) => Object.freeze({ spice, text });
  const LINES = Object.freeze([
    // ---- spice 1: cute, silly, absurd (20)
    L(1, 'I have no bones and no regrets.'),
    L(1, 'Is it snack time? It feels like snack time.'),
    L(1, 'I am 90 percent rice and 10 percent opinions.'),
    L(1, 'Somebody pet me. I did a good job existing.'),
    L(1, 'I heard a beat. My whole body is ears.'),
    L(1, 'Wiggle first. Questions later.'),
    L(1, 'I was told there would be bass.'),
    L(1, 'Round is a shape. I am in shape.'),
    L(1, 'I came here to bounce and I am all out of floor.'),
    L(1, 'This song goes squish. That is a compliment.'),
    L(1, 'Hello yes, I would like one (1) banger please.'),
    L(1, 'I do not have knees but I felt that in them.'),
    L(1, 'Tiny hands up! Oh wait.'),
    L(1, 'If I vibrate any harder I will become mochi ice cream.'),
    L(1, 'I am the vibe check. You passed. Barely.'),
    L(1, 'Somebody turn me up. I am very small.'),
    L(1, 'I think in drum fills.'),
    L(1, 'That hook lives in my head now. It pays no rent.'),
    L(1, 'I am soft outside and also soft inside. No surprises.'),
    L(1, 'Encore! I do not know what it means but ENCORE!'),
    // ---- spice 2: cheeky roasts of the host, the stage and the moment (25)
    L(2, 'Who let {host} cook? Nobody. {host} broke in.'),
    L(2, '{host} dances like the WiFi is buffering.'),
    L(2, 'That was a ten. Out of a hundred. Kidding. Mostly.'),
    L(2, 'I have heard better transitions from a microwave.'),
    L(2, '{host} said "one more song" three songs ago.'),
    L(2, 'Chat is quiet. Blink twice if {host} is holding you hostage.'),
    L(2, 'I am not saying it was mid. My face is saying it.'),
    L(2, 'Sir, this is a review show, not a therapy session.'),
    L(2, 'That bass just rearranged my filling.'),
    L(2, '{host} talks a lot for someone standing on my stage.'),
    L(2, 'I would clap but somebody forgot to draw me arms.'),
    L(2, 'Bold of you to press play with that much confidence.'),
    L(2, 'That intro took longer than my entire lifespan in a lunchbox.'),
    L(2, 'I have seen funerals with more energy. Wake up, chat!'),
    L(2, '{host} has two moods: yelling and loading.'),
    L(2, 'That verse walked in like it owned the place. Respect.'),
    L(2, 'I am not mad. I am just disappointed. And sticky.'),
    L(2, 'Somebody check on the snare. It has been through a lot.'),
    L(2, 'We do not skip songs here. We suffer together.'),
    L(2, 'The beat is innocent. Leave the beat out of this.'),
    L(2, '{host} called that a hot take. It was lukewarm at best.'),
    L(2, 'I bite. Gently. But I bite.'),
    L(2, 'This is my villain arc. It is very short and very round.'),
    L(2, 'I did not come here to be nice. I came here to be squishy.'),
    L(2, 'Autotune is doing overtime tonight. Give it a raise.'),
    // ---- spice 3: rude-ish roasts (15). Only with Spicy on. Still inside the house rules.
    L(3, 'That song slapped. Like a wet sock, but it slapped.'),
    L(3, '{host} has the rhythm of a shopping cart with one bad wheel.'),
    L(3, 'I have been dropped on better floors than this beat.'),
    L(3, 'Whoever mixed that owes my ears an apology and a snack.'),
    L(3, '{host}, your opinion has been noted and thrown in the bin.'),
    L(3, 'That hook was so sticky even I am jealous.'),
    L(3, 'I would roast {host} but I do not burn trash on a school night.'),
    L(3, 'This stage smells like confidence and bad decisions.'),
    L(3, 'Turn it up! I want the neighbours to file a complaint.'),
    L(3, 'I am small, round and ready to cause problems on purpose.'),
    L(3, '{host} peaked during the sound check.'),
    L(3, 'That drop hit me so hard I saw my ancestors. They were dumplings.'),
    L(3, 'Somebody cut {host}\'s mic. No reason. I just want to see it.'),
    L(3, 'I do not have a butt and I still shook it. Explain that.'),
    L(3, 'Chaos is my love language. Hide the furniture.'),
  ]);
  /** the three desk settings -> the highest spice a line may carry */
  const SPICE = Object.freeze({ mild: 1, plus: 2, spicy: 3 });
  const SPICE_LABEL = Object.freeze({ mild: 'Mild', plus: 'Mild+', spicy: 'Spicy' });
  /** words no line may ever carry (the test reads every line against it; a belt, not the whole trousers) */
  const BANNED = /\b(kill yourself|kys|suicide|retard|sexy|nude|naked|horny|gift me|send gifts?|win a|free sparks)\b/i;
  return { LINES, SPICE, SPICE_LABEL, BANNED };
});
