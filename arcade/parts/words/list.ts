// What a game for children does not say. Every entry is here for a reason a
// careful teacher would give on reading it aloud. A word that has an innocent
// everyday use children meet more often (nuts, clap, tail, puff) is not here:
// a list that cries wolf is switched off.
//
// One place for every game. To say one of these anyway (a beaver that is a
// beaver), pass it by name with its reason: see index.ts.

const words = (text: string) => text.trim().split(/\s+/)

/** Whole words. An "s" after one is read too. */
export const NOT_SAID: ReadonlySet<string> = new Set([
  // Rude, sexual or of the body, American and British.
  ...words(`anal anus arse ass asses badonkadonk ballsack bastard beaver bitch bitches bloody boff boink bollock bonk
    bonked bonker bonking bonko boner boob booby booty bra breasts bugger bukkake bum butt clit cock cocks condom coon crap crotch cum
    cunt damn dick dildo dong dork douche dyke ejaculate erection erotic fag faggot fanny fart fetish fuck fucker fucking gash genital
    groin hell ho hoe hooker horny hump jerkoff jizz kinky knob knocker knockers minge moob mimsy mimsies muff naked nipple nob nookie nude
    nutsack orgasm orgy panties pecker pee penis piss pimp poo poof poofter poop porn prick pube pubes pubic pussy pussies puke queef randy
    rectum schlong scrotum semen sex sexy shag shart shit shitty skank slag slapper slut slutty smut snatch spastic spunk strapon stripper
    suck sucks teabag testicle thong tit titty titties todger tosser turd twat twink vagina viagra vibrator vomit wang wank wanker
    weed weiner wiener willy willies whore`),
  // Drink, drugs, and how people talk about them.
  ...words(`bong cocaine drunk ecstasy heroin ketamine marijuana meth opium roach spliff stash stoned stoner`),
  // Words that demean a people, a body, a mind or a family.
  ...words(`chav chinaman chink cretin cripple crippled darkie dago eskimo gimp gippo gook gyp gypped gypsy halfwit hunchback
    injun jap kike kraut lardass lunatic midget mong mongol moron moronic nigga nigger nip oriental paki pikey redskin retard retarded
    spaz spic squaw tranny wetback wop yid`),
  // Words that judge a child.
  ...words(`cheater dumb fatso fatty hopeless idiot imbecile lame loser losers pathetic stupid ugly useless weakling worthless`),
  // Somebody else's names.
  ...words(`disney lego minecraft nintendo pikachu pokemon puffle roblox snork`),
])

/** Words that are plain alone and not together. A space here is any gap or mark between them. */
export const NOT_SAID_TOGETHER: readonly string[] = [
  "back door", "big blow", "blow job", "blow me", "bump uglies", "cherry off", "gold shower", "golden shower", "gold rain",
  "golden rain", "hand job", "hold my beer", "holes one", "in you slip", "more than a mouthful", "my balls", "nut for two",
  "puff puff", "puff puffs", "pull one off", "pull one out", "pulling one out", "rub one out", "swing both ways",
  "swings both ways", "your balls",
]
