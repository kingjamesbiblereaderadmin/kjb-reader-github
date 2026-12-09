// Words the Authorised Version reads with a short "a".
//
// The voice is British, and British English lengthens the "a" in a whole class
// of words (pass, last, after, ask, cast, half): it says "pahss", "lahst",
// "ahfter". The Authorised Version is read aloud with the short vowel of "cat"
// in all of them, and the long one is what a listener hears as "pause" instead
// of "pass".
//
// These are pinned in IPA rather than respelled, so the vowel cannot drift: the
// consonants stay British (no rhotic r), only the vowel is the short one.

export const SHORT_A_IPA: Record<string, string> = {
  pass: 'pæs', passes: 'ˈpæsɪz', passed: 'pæst', passest: 'ˈpæsɪst', passeth: 'ˈpæsɪθ', passing: 'ˈpæsɪŋ',
  last: 'læst',
  after: 'ˈæftə', afterward: 'ˈæftəwəd', afterwards: 'ˈæftəwədz',
  ask: 'æsk', asks: 'æsks', asked: 'æskt', askest: 'ˈæskɪst', asketh: 'ˈæskɪθ', asking: 'ˈæskɪŋ',
  cast: 'kæst', casts: 'kæsts', castest: 'ˈkæstɪst', casteth: 'ˈkæstɪθ', casting: 'ˈkæstɪŋ',
  half: 'hæf',
  fast: 'fæst', fasted: 'ˈfæstɪd', fasting: 'ˈfæstɪŋ',
  master: 'ˈmæstə', masters: 'ˈmæstəz',
  command: 'kəˈmænd', commands: 'kəˈmændz', commanded: 'kəˈmændɪd', commandest: 'kəˈmændɪst',
  commandeth: 'kəˈmændɪθ', commanding: 'kəˈmændɪŋ', commandment: 'kəˈmændmənt', commandments: 'kəˈmændmənts',
  demand: 'dɪˈmænd', demanded: 'dɪˈmændɪd',
  plant: 'plænt', plants: 'plænts', planted: 'ˈplæntɪd', plantest: 'ˈplæntɪst', planteth: 'ˈplæntɪθ', planting: 'ˈplæntɪŋ',
  rather: 'ˈræðə',
  grass: 'græs',
  brass: 'bræs',
  glass: 'glæs',
  bath: 'bæθ',
  path: 'pæθ', paths: 'pæðz',
  laugh: 'læf', laughed: 'læft', laughter: 'ˈlæftə', laughing: 'ˈlæfɪŋ',
  chance: 'tʃæns', chances: 'ˈtʃænsɪz', chanced: 'tʃænst',
  dance: 'dæns', danced: 'dænst', dancing: 'ˈdænsɪŋ',
  example: 'ɪgˈzæmpəl', examples: 'ɪgˈzæmpəlz',
  grant: 'grænt', granted: 'ˈgræntɪd',
  task: 'tæsk', tasks: 'tæsks',
  staff: 'stæf',
  craft: 'kræft', crafts: 'kræfts', craftsman: 'ˈkræftsmən', craftsmen: 'ˈkræftsmən',
  // The rest of the same class, found by sweeping every distinct word in the
  // text rather than by remembering examples: British English lengthens the
  // "a" here too, and the Authorised reading keeps it short. The archaic forms
  // are pinned as whole words as well, because a split "-eth" verb loses its
  // stem's pin.
  answer: 'ˈænsə', answers: 'ˈænsəz', answered: 'ˈænsəd', answering: 'ˈænsərɪŋ',
  answerest: 'ˈænsərɪst', answereth: 'ˈænsərɪθ',
  advance: 'ədˈvæns', advanced: 'ədˈvænst', advancing: 'ədˈvænsɪŋ', advanceth: 'ədˈvænsɪθ',
  advantage: 'ədˈvæntɪdʒ', advantageth: 'ədˈvæntɪdʒɪθ',
  branch: 'bræntʃ', branches: 'ˈbræntʃɪz',
  chant: 'tʃænt',
  slander: 'ˈslændə', slanders: 'ˈslændəz', slandered: 'ˈslændəd',
  slanderers: 'ˈslændərəz', slanderest: 'ˈslændərɪst', slandereth: 'ˈslændərɪθ',
  slanderous: 'ˈslændərəs',
  enchantment: 'ɪnˈtʃæntmənt', enchantments: 'ɪnˈtʃæntmənts',
  blast: 'blæst', blasts: 'blæsts', blasting: 'ˈblæstɪŋ',
  chaff: 'tʃæf',
  shaft: 'ʃæft', shafts: 'ʃæfts',
  draught: 'dræft', draughts: 'dræfts',
  calf: 'kæf', calves: 'kævz',
  pransing: 'ˈprænsɪŋ', pransings: 'ˈprænsɪŋz',
};

export const SHORT_A_WORDS = Object.keys(SHORT_A_IPA);

export const SHORT_A_RE = new RegExp(`\\b(?:${SHORT_A_WORDS.join('|')})\\b`, 'i');