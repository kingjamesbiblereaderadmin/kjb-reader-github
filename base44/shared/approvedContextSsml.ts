// New approval cycle: original spelling plus explicit IPA, no respelling aliases.
// Context rules target tested senses; unresolved senses are left to the voice.
// Native apps consume these same ordered rules from the generated bundle.
export const APPROVED_IPA_RULES = [
  // User-approved Walker §437: sharp s in noun/adjective; voiced z in verb.
  {"word":"close","ipa":"kləʊz","before":"","after":"^\\s+up the breaches\\b"},
  {"word":"close","ipa":"kləʊs","before":"","after":""},
  {"word":"refuse","ipa":"ˈrɛfjuːs","before":"\\b(?:vile|offscouring) and\\s*$","after":""},
  {"word":"refuse","ipa":"ˈrɛfjuːs","before":"","after":"^\\s+of the wheat\\b"},
  {"word":"refuse","ipa":"rɪˈfjuːz","before":"","after":""},
  // User-approved Walker §252/469 long-e reading, all PCE contexts.
  {"word":"neither","ipa":"ˈniːðə","before":"","after":""},
  {"word":"either","ipa":"ˈiːðə","before":"","after":""},
  {"word":"shewbread","ipa":"ˈʃəʊbred","before":"","after":""},
  {"word":"shewedst","ipa":"ˈʃəʊdɪst","before":"","after":""},
  {"word":"shewest","ipa":"ˈʃəʊɪst","before":"","after":""},
  {"word":"shew","ipa":"ʃəʊ","before":"","after":""},
  {"word":"shewed","ipa":"ʃəʊd","before":"","after":""},
  {"word":"shewing","ipa":"ˈʃəʊɪŋ","before":"","after":""},
  {"word":"defileth","ipa":"dɪˈfaɪlɪθ","before":"\\bthat which cometh out of the man,? that\\s*$","after":"^\\s+the man\\b"},
  {"word":"cometh","ipa":"ˈkʌmɪθ","before":"","after":""},
  {"word":"ceaseth","ipa":"ˈsiːsɪθ","before":"","after":""},
  {"word":"chargeth","ipa":"ˈtʃɑːdʒəθ","before":"","after":""},
  {"word":"chooseth","ipa":"ˈtʃuːzəθ","before":"","after":""},
  {"word":"cleanseth","ipa":"ˈklenzəθ","before":"","after":""},
  {"word":"clotheth","ipa":"ˈkləʊðəθ","before":"","after":""},
  {"word":"saith","ipa":"ˈseɪəθ","before":"","after":""},
  {"word":"filthiness","ipa":"ˈfɪlθɪnəs","before":"","after":""},
  {"word":"defaming","ipa":"dɪˈfeɪmɪŋ","before":"","after":""},
  {"word":"sheweth","ipa":"ˈʃəʊəθ","before":"","after":""},
  {"word":"ye","ipa":"jiː","before":"","after":""},
  {word:'sow',ipa:'səʊ',before:'',after:'^(?!\\s+that was washed\\b)'},
  {"word":"haven","ipa":"ˈheɪvən","before":"","after":""},
  {"word":"grate","ipa":"ɡreɪt","before":"","after":""},
  {"word":"dine","ipa":"daɪn","before":"","after":""},
  {"word":"dipped","ipa":"dɪpt","before":"","after":""},
  {"word":"direct","ipa":"dɪˈrekt","before":"","after":""},
  {"word":"direction","ipa":"dɪˈrekʃən","before":"","after":""},
  {"word":"directly","ipa":"dɪˈrektli","before":"","after":""},
  {"word":"disallow","ipa":"ˌdɪsəˈlaʊ","before":"","after":""},
  {"word":"disallowed","ipa":"ˌdɪsəˈlaʊd","before":"","after":""},
  {"word":"discerned","ipa":"dɪˈsɜːnd","before":"","after":""},
  {"word":"discourage","ipa":"dɪsˈkʌrɪdʒ","before":"","after":""},
  {"word":"discouraged","ipa":"dɪsˈkʌrɪdʒd","before":"","after":""},
  {"word":"discover","ipa":"dɪˈskʌvə","before":"","after":""},
  {"word":"discovered","ipa":"dɪˈskʌvəd","before":"","after":""},
  {"word":"discreet","ipa":"dɪˈskriːt","before":"","after":""},
  {"word":"disinherit","ipa":"ˌdɪsɪnˈherɪt","before":"","after":""},
  {"word":"dismayed","ipa":"dɪsˈmeɪd","before":"","after":""},
  {"word":"displease","ipa":"dɪsˈpliːz","before":"","after":""},
  {"word":"dispossess","ipa":"ˌdɪspəˈzes","before":"","after":""},
  {"word":"dispossessed","ipa":"ˌdɪspəˈzest","before":"","after":""},
  {"word":"distant","ipa":"ˈdɪstənt","before":"","after":""},
  {"word":"divineth","ipa":"dɪˈvaɪnɪθ","before":"","after":""},
  {"word":"divorcement","ipa":"dɪˈvɔːsmənt","before":"","after":""},
  {"word":"doer","ipa":"ˈduːə","before":"","after":""},
  {"word":"doing","ipa":"ˈduːɪŋ","before":"","after":""},
  {"word":"doings","ipa":"ˈduːɪŋz","before":"","after":""},
  {"word":"dough","ipa":"dəʊ","before":"","after":""},
  {"word":"drave","ipa":"dreɪv","before":"","after":""},
  {"word":"drawer","ipa":"ˈdrɔːə","before":"","after":""},
  {"word":"dresseth","ipa":"ˈdresɪθ","before":"","after":""},
  {"word":"dried","ipa":"draɪd","before":"","after":""},
  {"word":"droves","ipa":"drəʊvz","before":"","after":""},
  {"word":"dwarf","ipa":"dwɔːf","before":"","after":""},
  {"word":"dwelled","ipa":"dweld","before":"","after":""},
  {"word":"dwellingplace","ipa":"ˈdwelɪŋpleɪs","before":"","after":""},
  {"word":"dyed","ipa":"daɪd","before":"","after":""},
  {"word":"dying","ipa":"ˈdaɪɪŋ","before":"","after":""},
  {"word":"earing","ipa":"ˈɪərɪŋ","before":"","after":""},
  {"word":"earring","ipa":"ˈɪərɪŋ","before":"","after":""},
  {"word":"earrings","ipa":"ˈɪərɪŋz","before":"","after":""},
  {"word":"easier","ipa":"ˈiːziə","before":"","after":""},
  {"word":"eatest","ipa":"ˈiːtɪst","before":"","after":""},
  {"word":"edges","ipa":"ˈedʒɪz","before":"","after":""},
  {"word":"embroider","ipa":"ɪmˈbrɔɪdə","before":"","after":""},
  {"word":"embroiderer","ipa":"ɪmˈbrɔɪdərə","before":"","after":""},
  {"word":"employ","ipa":"ɪmˈplɔɪ","before":"","after":""},
  {"word":"enchanter","ipa":"ɪnˈtʃɑːntə","before":"","after":""},
  {"word":"enchantment","ipa":"ɪnˈtʃɑːntmənt","before":"","after":""},
  {"word":"encourage","ipa":"ɪnˈkʌrɪdʒ","before":"","after":""},
  {"word":"endow","ipa":"ɪnˈdaʊ","before":"","after":""},
  {"word":"ends","ipa":"endz","before":"","after":""},
  {"word":"endued","ipa":"ɪnˈdjuːd","before":"","after":""},
  {"word":"engraver","ipa":"ɪnˈɡreɪvə","before":"","after":""},
  {"word":"engravings","ipa":"ɪnˈɡreɪvɪŋz","before":"","after":""},
  {"word":"engrave","ipa":"ɪnˈɡreɪv","before":"","after":""},
  {"word":"enjoy","ipa":"ɪnˈdʒɔɪ","before":"","after":""},
  {"word":"enlargeth","ipa":"ɪnˈlɑːdʒɪθ","before":"","after":""},
  {"word":"envied","ipa":"ˈenvid","before":"","after":""},
  {"word":"errand","ipa":"ˈerənd","before":"","after":""},
  {"word":"emerods","ipa":"ˈemərɒdz","before":"","after":""},
  {"word":"depths","ipa":"dɛpθs","before":"","after":""},
  {"word":"descended","ipa":"dɪˈsɛndɪd","before":"","after":""},
  {"word":"desire","ipa":"dɪˈzaɪə","before":"","after":""},
  {"word":"destroy","ipa":"dɪˈstrɔɪ","before":"","after":""},
  {"word":"destroyed","ipa":"dɪˈstrɔɪd","before":"","after":""},
  {"word":"destroyer","ipa":"dɪˈstrɔɪə","before":"","after":""},
  {"word":"determine","ipa":"dɪˈtɜːmɪn","before":"","after":""},
  {"word":"devise","ipa":"dɪˈvaɪz","before":"","after":""},
  {"word":"dam","ipa":"dæm","before":"","after":""},
  {"word":"dances","ipa":"ˈdɑːnsɪz","before":"","after":""},
  {"word":"dancing","ipa":"ˈdɑːnsɪŋ","before":"","after":""},
  {"word":"darkened","ipa":"ˈdɑːkənd","before":"","after":""},
  {"word":"darkness","ipa":"ˈdɑːknəs","before":"","after":""},
  {"word":"dashed","ipa":"dæʃt","before":"","after":""},
  {"word":"daubed","ipa":"dɔːbd","before":"","after":""},
  {"word":"daughter","ipa":"ˈdɔːtə","before":"","after":""},
  {"word":"daughters","ipa":"ˈdɔːtəz","before":"","after":""},
  {"word":"deaf","ipa":"dɛf","before":"","after":""},
  {"word":"deal","ipa":"diːl","before":"","after":""},
  {"word":"dealest","ipa":"ˈdiːlɪst","before":"","after":""},
  {"word":"dealt","ipa":"dɛlt","before":"","after":""},
  {"word":"deceitfully","ipa":"dɪˈsiːtfəli","before":"","after":""},
  {"word":"declared","ipa":"dɪˈkleəd","before":"","after":""},
  {"word":"decline","ipa":"dɪˈklaɪn","before":"","after":""},
  {"word":"deed","ipa":"diːd","before":"","after":""},
  {"word":"delay","ipa":"dɪˈleɪ","before":"","after":""},
  {"word":"delayed","ipa":"dɪˈleɪd","before":"","after":""},
  {"word":"deliver","ipa":"dɪˈlɪvə","before":"","after":""},
  {"word":"demanded","ipa":"dɪˈmɑːndɪd","before":"","after":""},
  {"word":"ephod","ipa":"ˈiːfɒd","before":"","after":""},
  {"word":"cry","ipa":"kraɪ","before":"","after":""},
  {"word":"cried","ipa":"kraɪd","before":"","after":""},
  {"word":"criest","ipa":"ˈkraɪɪst","before":"","after":""},
  {"word":"crieth","ipa":"ˈkraɪɪθ","before":"","after":""},
  {"word":"crown","ipa":"kraʊn","before":"","after":""},
  {"word":"cruel","ipa":"ˈkruːəl","before":"","after":""},
  {"word":"cubit","ipa":"ˈkjuːbɪt","before":"","after":""},
  {"word":"cubits","ipa":"ˈkjuːbɪts","before":"","after":""},
  {"word":"cunning","ipa":"ˈkʌnɪŋ","before":"","after":""},
  {"word":"curious","ipa":"ˈkjʊəriəs","before":"","after":""},
  {"word":"curtain","ipa":"ˈkɜːtən","before":"","after":""},
  {"word":"curtains","ipa":"ˈkɜːtənz","before":"","after":""},
  {"word":"blessed","ipa":"blɛst","before":"\\bhe whom thou blessest is\\s+$","after":"^,"},
  {"word":"blessed","ipa":"blɛst","before":"\\bfor they are\\s+$","after":"^\\."},
  {"word":"blessed","ipa":"blɛst","before":"\\bthou shalt be\\s+$","after":"^\\s+above all people\\b"},
  {"word":"blessed","ipa":"blɛst","before":"\\bAsher be\\s+$","after":"^\\s+with children\\b"},
  {"word":"blessed","ipa":"blɛst","before":"\\bhe shall be\\s+$","after":"^\\s*\\."},
  {"word":"confounded","ipa":"kənˈfaʊndɪd","before":"","after":""},
  {"word":"conscience","ipa":"ˈkɒnʃəns","before":"","after":""},
  {"word":"consciences","ipa":"ˈkɒnʃənsɪz","before":"","after":""},
  {"word":"consecrate","ipa":"ˈkɒnsɪkreɪt","before":"","after":""},
  {"word":"consecrated","ipa":"ˈkɒnsɪkreɪtɪd","before":"","after":""},
  {"word":"consecration","ipa":"ˌkɒnsɪˈkreɪʃən","before":"","after":""},
  {"word":"blessed","ipa":"blɛst","before":"\\b(?:and|he|they|God|LORD)\\s+$","after":"^\\s+(?:him|her|them|Rebekah|his son Isaac|the LORD God)\\b"},
  {"word":"comfort","ipa":"ˈkʌmfət","before":"","after":""},
  {"word":"comforted","ipa":"ˈkʌmfətɪd","before":"","after":""},
  {"word":"comforteth","ipa":"ˈkʌmfətɪθ","before":"","after":""},
  {"word":"comforter","ipa":"ˈkʌmfətə","before":"","after":""},
  {"word":"comfortless","ipa":"ˈkʌmfətləs","before":"","after":""},
  {"word":"cloth","ipa":"klɒθ","before":"","after":""},
  {"word":"clothe","ipa":"kləʊð","before":"","after":""},
  {"word":"clothed","ipa":"kləʊðd","before":"","after":""},
  {"word":"clothes","ipa":"kləʊðz","before":"","after":""},
  {"word":"clothing","ipa":"ˈkləʊðɪŋ","before":"","after":""},
  {"word":"cloths","ipa":"klɒθs","before":"","after":""},
  {"word":"blessed","ipa":"blɛst","before":"\\b(?:all (?:the )?families of the earth|all the nations of the earth)\\s+(?:shall\\s+)?be\\s+$","after":""},
  {"word":"beloved","ipa":"bɪˈlʌvɪd","before":"\\band her\\s+$","after":"^,\\s+which was not beloved\\b"},
  {"word":"beloved","ipa":"bɪˈlʌvɪd","before":"\\band her beloved,\\s+which was not\\s+$","after":""},
  {"word":"bowels","ipa":"ˈbaʊəlz","before":"","after":""},
  {"word":"breath","ipa":"brɛθ","before":"","after":""},
  {"word":"breathe","ipa":"briːð","before":"","after":""},
  {"word":"breathed","ipa":"briːðd","before":"","after":""},
  {"word":"breatheth","ipa":"ˈbriːðɪθ","before":"","after":""},
  {"word":"breathing","ipa":"ˈbriːðɪŋ","before":"","after":""},
  {"word":"closed","ipa":"kləʊzd","before":"","after":""},
  {"word":"closer","ipa":"ˈkləʊsə","before":"","after":""},
  {"word":"excuse","ipa":"ɪkˈskjuːs","before":"\\b(?:make|without)\\s+$","after":""},
  {"word":"excuse","ipa":"ɪkˈskjuːz","before":"","after":"^\\s+ourselves\\b"},
  {"word":"bason","ipa":"ˈbeɪsən","before":"","after":""},
  {"word":"basons","ipa":"ˈbeɪsənz","before":"","after":""},
  {"word":"aul","ipa":"ɔːl","before":"","after":""},
  {"word":"avengeth","ipa":"ə.ˈvendʒ.ɪθ","before":"","after":""},
  {"word":"affrighted","ipa":"əˈfraɪtɪd","before":"","after":""},
  {"word":"athirst","ipa":"ə.ˈθɜːst","before":"","after":""},
  {"word":"bullock","ipa":"ˈbʊlək","before":"","after":""},
  {"word":"bullocks","ipa":"ˈbʊləks","before":"","after":""},
  {
    "word": "associate",
    "ipa": "əˈsəʊʃieɪt",
    "before": "",
    "after": ""
  },
  {
    "word": "calf",
    "ipa": "kɑːf",
    "before": "",
    "after": ""
  },
  {
    "word": "calves",
    "ipa": "kɑːvz",
    "before": "",
    "after": ""
  },
  {
    "word": "calve",
    "ipa": "kɑːv",
    "before": "",
    "after": ""
  },
  {
    "word": "calved",
    "ipa": "kɑːvd",
    "before": "",
    "after": ""
  },
  {
    "word": "calveth",
    "ipa": "ˈkɑːvɪθ",
    "before": "",
    "after": ""
  },
  {
    "word": "live",
    "ipa": "laɪv",
    "before": "",
    "after": "^\\s+(?:coal|ox|goat)\\b"
  },
  {
    "word": "live",
    "ipa": "lɪv",
    "before": "",
    "after": ""
  },
  {
    "word": "lives",
    "ipa": "laɪvz",
    "before": "\\b(?:our|their|your|his|her)\\s+$",
    "after": ""
  },
  {
    "word": "life",
    "ipa": "laɪf",
    "before": "",
    "after": ""
  },
  {
    "word": "give",
    "ipa": "ɡɪv",
    "before": "",
    "after": ""
  },
  {
    "word": "present",
    "ipa": "prɪˈzɛnt",
    "before": "",
    "after": "^\\s+(?:your bodies|thyself|yourselves|yourself|himself|herself|themselves)\\b"
  },
  {
    "word": "present",
    "ipa": "ˈprɛzənt",
    "before": "\\b(?:a|the|all|his|her|their|thy|my|our|your)\\s+$",
    "after": ""
  },
  {
    "word": "present",
    "ipa": "ˈprɛzənt",
    "before": "",
    "after": "^\\s+in spirit\\b"
  },
  {
    "word": "use",
    "ipa": "juːs",
    "before": "\\b(?:the|a|an|any|no|other|unclean|natural|master's|necessary|every|of|its|their|his|her|thy|my|our|your)\\s+$",
    "after": ""
  },
  {
    "word": "use",
    "ipa": "juːz",
    "before": "",
    "after": "^\\s+not vain\\b"
  },
  {"word":"use","ipa":"juːz","before":"","after":""},
  {
    "word": "selah",
    "ipa": "ˈsiːlə",
    "before": "",
    "after": ""
  },
  {
    "word": "favour",
    "ipa": "ˈfeɪvə",
    "before": "",
    "after": ""
  },
  {
    "word": "favourest",
    "ipa": "ˈfeɪvərɪst",
    "before": "",
    "after": ""
  },
  {
    "word": "wound",
    "ipa": "waʊnd",
    "before": "",
    "after": "^\\s*(?:(?:it|him|them)\\s+)?(?:about|round|roundabout|up|in\\s+linen)\\b"
  },
  {
    "word": "wound",
    "ipa": "wuːnd",
    "before": "",
    "after": ""
  },
  {
    "word": "desert",
    "ipa": "dɪˈzɜːt",
    "before": "\\btheir\\s+$",
    "after": ""
  },
  {
    "word": "deserts",
    "ipa": "dɪˈzɜːts",
    "before": "\\btheir\\s+$",
    "after": ""
  },
  {"word":"deserts","ipa":"ˈdɛzəts","before":"","after":""},
  {
    "word": "desert",
    "ipa": "ˈdɛzət",
    "before": "",
    "after": ""
  },
  {
    "word": "tear",
    "ipa": "tɛə",
    "before": "",
    "after": ""
  },
  {
    "word": "tears",
    "ipa": "tɪəz",
    "before": "",
    "after": ""
  },
  {
    "word": "blessed",
    "ipa": "blɛst",
    "before": "\\b(?:have|hast|has|hath|had|having)\\s+(?:(?:not|already|also|thus)\\s+)?$",
    "after": ""
  },
  {
    "word": "blessed",
    "ipa": "ˈblɛsɪd",
    "before": "\\b(?:a|an|the|most|thy|my|his|her|our|your|be|am|is|are|art|was|were|being)\\s*$",
    "after": ""
  },
  {
    "word": "blessed",
    "ipa": "ˈblɛsɪd",
    "before": "",
    "after": "^\\s*(?:be|is|are|art|shall|shalt|of|above|for|in|with|hope|and\\s+holy|to\\s+give)\\b"
  },
  {
    "word": "blessed",
    "ipa": "ˈblɛsɪd",
    "before": "\\bcall(?:ed)?\\s+(?:me|us|them|him|her|you|thee)\\s*$",
    "after": ""
  },
  {
    "word": "blessed",
    "ipa": "blɛst",
    "before": "",
    "after": ""
  },
  {
    "word": "bow",
    "ipa": "baʊ",
    "before": "",
    "after": "^\\s+(?:down|myself|yourselves|yourself|thyself|himself|themselves|thine ear|thy heavens|(?:my|the) knees?)\\b"
  },
  {
    "word": "bow",
    "ipa": "bəʊ",
    "before": "",
    "after": "^\\s+and\\s+(?:arrows|spear|shield|lance)\\b"
  },
  {
    "word": "bow",
    "ipa": "bəʊ",
    "before": "\\b(?:bent|battle|deceitful|my|his|her|their|thy|our|your|the|a|this|that|with|whose|by|on)\\s+$",
    "after": ""
  },
  {
    "word": "bow",
    "ipa": "baʊ",
    "before": "",
    "after": "^\\s+(?:unto|to|before)\\b"
  },
  {
    "word": "bow",
    "ipa": "baʊ",
    "before": "",
    "after": ""
  },
  {
    "word": "bowed",
    "ipa": "baʊd",
    "before": "",
    "after": ""
  },
  {
    "word": "boweth",
    "ipa": "ˈbaʊɪθ",
    "before": "",
    "after": ""
  },
  {
    "word": "bowing",
    "ipa": "ˈbaʊɪŋ",
    "before": "",
    "after": ""
  },
  {
    "word": "bows",
    "ipa": "bəʊz",
    "before": "",
    "after": ""
  },
  {
    "word": "chastisement",
    "ipa": "tʃæˈstaɪzmənt",
    "before": "",
    "after": ""
  },
  {
    "word": "brasen",
    "ipa": "ˈbreɪzən",
    "before": "",
    "after": ""
  },
  {
    "word": "brood",
    "ipa": "bruːd",
    "before": "",
    "after": ""
  },
  {
    "word": "budded",
    "ipa": "ˈbʌdɪd",
    "before": "",
    "after": ""
  },
  {
    "word": "chamois",
    "ipa": "ˈʃæmwɑː",
    "before": "",
    "after": ""
  },
  {
    "word": "chapiter",
    "ipa": "ˈtʃæpɪtə",
    "before": "",
    "after": ""
  },
  {
    "word": "chapiters",
    "ipa": "ˈtʃæpɪtəz",
    "before": "",
    "after": ""
  },
  {
    "word": "chaste",
    "ipa": "tʃeɪst",
    "before": "",
    "after": ""
  },
  {
    "word": "chasten",
    "ipa": "ˈtʃeɪsən",
    "before": "",
    "after": ""
  },
  {
    "word": "chastened",
    "ipa": "ˈtʃeɪsənd",
    "before": "",
    "after": ""
  },
  {
    "word": "chasteneth",
    "ipa": "ˈtʃeɪsənɪθ",
    "before": "",
    "after": ""
  },
  {
    "word": "chastening",
    "ipa": "ˈtʃeɪsənɪŋ",
    "before": "",
    "after": ""
  },
  {
    "word": "chastise",
    "ipa": "tʃæˈstaɪz",
    "before": "",
    "after": ""
  },
  {
    "word": "chastised",
    "ipa": "tʃæˈstaɪzd",
    "before": "",
    "after": ""
  },
  {
    "word": "chastiseth",
    "ipa": "tʃæˈstaɪzɪθ",
    "before": "",
    "after": ""
  },
  {
    "word": "scourge",
    "ipa": "skɜːdʒ",
    "before": "",
    "after": ""
  },
  {
    "word": "scourged",
    "ipa": "skɜːdʒd",
    "before": "",
    "after": ""
  },
  {
    "word": "scourges",
    "ipa": "ˈskɜːdʒɪz",
    "before": "",
    "after": ""
  },
  {
    "word": "scourging",
    "ipa": "ˈskɜːdʒɪŋ",
    "before": "",
    "after": ""
  },
  {
    "word": "scourgings",
    "ipa": "ˈskɜːdʒɪŋz",
    "before": "",
    "after": ""
  },
  {
    "word": "levites",
    "ipa": "ˈliː.vaɪts",
    "before": "",
    "after": ""
  },
  {
    "word": "tithe",
    "ipa": "taɪð",
    "before": "",
    "after": ""
  },
  {
    "word": "tithes",
    "ipa": "taɪðz",
    "before": "",
    "after": ""
  },
  {
    "word": "tithing",
    "ipa": "taɪðɪŋ",
    "before": "",
    "after": ""
  },
  {
    "word": "hath",
    "ipa": "hæθ",
    "before": "",
    "after": ""
  },
  {
    "word": "doest",
    "ipa": "ˈduːəst",
    "before": "",
    "after": ""
  },
  {
    "word": "dost",
    "ipa": "dʌst",
    "before": "",
    "after": ""
  },
  {
    "word": "didst",
    "ipa": "dɪdst",
    "before": "",
    "after": ""
  },
  {
    "word": "shalt",
    "ipa": "ʃælt",
    "before": "",
    "after": ""
  },
  {
    "word": "wilt",
    "ipa": "wɪlt",
    "before": "",
    "after": ""
  },
  {
    "word": "dinah",
    "ipa": "ˈdaɪnə",
    "before": "",
    "after": ""
  },
  {
    "word": "perizzites",
    "ipa": "ˈpɜːɪzzaɪtɪs",
    "before": "",
    "after": ""
  },
  {
    "word": "perizzite",
    "ipa": "ˈpɜːɪzaɪt",
    "before": "",
    "after": ""
  },
  {
    "word": "coney",
    "ipa": "ˈkʌni",
    "before": "",
    "after": ""
  },
  {
    "word": "conies",
    "ipa": "ˈkʌniz",
    "before": "",
    "after": ""
  }
,
  {"word":"timbrel","ipa":"ˈtɪmbrəl","before":"","after":""},
  {"word":"timbrels","ipa":"ˈtɪmbrəlz","before":"","after":""},
  {"word":"couch","ipa":"kaʊtʃ","before":"","after":""},
  {"word":"couched","ipa":"kaʊtʃt","before":"","after":""},
  {"word":"couches","ipa":"ˈkaʊtʃɪz","before":"","after":""},
  {"word":"crowneth","ipa":"ˈkraʊnɪθ","before":"","after":""},
  {"word":"ephah","ipa":"ˈiːfə","before":"","after":""},
{"word":"marketh","ipa":"ˈmɑːkɪθ","before":"","after":""},
{"word":"imputeth","ipa":"ɪmˈpjuːtɪθ","before":"","after":""},
{"word":"bade","ipa":"beɪd","before":"","after":""},
{"word":"doeth","ipa":"ˈduːɪθ","before":"","after":""},
  {"word":"tabret","ipa":"ˈtæbrɪt","before":"","after":""},
  {"word":"tabrets","ipa":"ˈtæbrɪts","before":"","after":""},
{"word":"jubile","ipa":"ˈdʒuːbɪliː","before":"","after":""},
{"word":"hallowed","ipa":"ˈhæləʊd","before":"","after":""},
{"word":"ewe","ipa":"juː","before":"","after":""},
{"word":"ewes","ipa":"juːz","before":"","after":""},
{"word":"err","ipa":"ɜː","before":"","after":""},
{"word":"erred","ipa":"ɜːd","before":"","after":""},
{"word":"yea","ipa":"jeɪ","before":"","after":""},
{"word":"eschew","ipa":"ɪsˈtʃuː","before":"","after":""},
{"word":"eschewed","ipa":"ɪsˈtʃuːd","before":"","after":""},
{"word":"escheweth","ipa":"ɪsˈtʃuːɪθ","before":"","after":""},
{"word":"ensign","ipa":"ˈensən","before":"","after":""},
{"word":"ensigns","ipa":"ˈensənz","before":"","after":""},
{"word":"esteeming","ipa":"ɪˈstiːmɪŋ","before":"","after":""},
{"word":"fleeth","ipa":"ˈfliːɪθ","before":"","after":""},
{"word":"floweth","ipa":"ˈfləʊɪθ","before":"","after":""},
{"word":"dealeth","ipa":"ˈdiːlɪθ","before":"","after":""},
{"word":"girded","ipa":"ˈɡɜːdɪd","before":"","after":""},
{"word":"girdedst","ipa":"ˈɡɜːdɪdst","before":"","after":""},
{"word":"girdeth","ipa":"ˈɡɜːdɪθ","before":"","after":""},
{"word":"girding","ipa":"ˈɡɜːdɪŋ","before":"","after":""},
{"word":"girdle","ipa":"ˈɡɜːdəl","before":"","after":""},
{"word":"girdles","ipa":"ˈɡɜːdəlz","before":"","after":""},
{"word":"putteth","ipa":"ˈpʊtɪθ","before":"","after":""},
{"word":"ephod","ipa":"ˈiːfɒd","before":"","after":""},
{"word":"gird","ipa":"ɡɜːd","before":"","after":""},
{"word":"arches","ipa":"ˈɑːtʃɪz","before":"","after":""},
{"word":"asp","ipa":"æsp","before":"","after":""},
{"word":"asps","ipa":"æsps","before":"","after":""},
{"word":"i","ipa":"aɪ","before":"","after":"^\\s+John(?:,\\s+who|\\s+saw)\\b"},
{"word":"poureth","ipa":"ˈpɔːrɪθ","before":"","after":""},
{"word":"brickkiln","ipa":"ˈbrɪkˌkɪln","before":"","after":""},
{"word":"buffet","ipa":"ˈbʌfɪt","before":"","after":""},
{"word":"buffeted","ipa":"ˈbʌfɪtɪd","before":"","after":""},
{"word":"prophecy","ipa":"ˈpɹɒfɪsi","before":"","after":""},
{"word":"prophecies","ipa":"ˈpɹɒfɪsiz","before":"","after":""},
{"word":"prophesy","ipa":"ˈpɹɒfɪsaɪ","before":"","after":""},
{"word":"prophesied","ipa":"ˈpɹɒfɪsaɪd","before":"","after":""},
{"word":"prophesieth","ipa":"ˈpɹɒfɪsaɪɪθ","before":"","after":""},
{"word":"prophesying","ipa":"ˈpɹɒfɪsaɪɪŋ","before":"","after":""},
{"word":"prophesyings","ipa":"ˈpɹɒfɪsaɪɪŋz","before":"","after":""},
] as const;
const approvedWords = new Set<string>(["charge", "chargeable", "charged", "chargedst", "charger", "chargers", "charges", "chargest", "charging", "chariot", "chariots", "charitably", "charity", "charmed", "charmer", "charmers", "charming", "chase", "chased", "chaseth", "chasing", "chastenest", "chatter", "check", "checker", "cheek", "cheeks", "cheer", "cheereth", "cheerful", "cheerfully", "cheerfulness", "cheese", "cheeses", "chafed", "chaff", "chain", "chains", "chalcedony", "chalkstones", "challengeth", "chamber", "chambering", "chamberlain", "chamberlains", "chambers", "chameleon", "champaign", "champion", "chance", "chancellor", "chanceth", "change", "changeable", "changed", "changers", "changes", "changest", "changeth", "changing", "channel", "channels", "chant", "chapel", "chapmen", "chapt", "caught", "caul", "cauls", "cause", "caused", "causeless", "causes", "causest", "causeth", "causeway", "causing", "cave", "cave's", "caves", "cease", "ceased", "ceasing", "cedar", "cedars", "celebrate", "celestial", "cellars", "censer", "censers", "centurion", "centurion's", "centurions", "ceremonies", "certain", "certainly", "certainty", "certified", "certify", "carnally", "carpenter", "carpenter's", "carpenters", "carriage", "carriages", "carried", "carriest", "carrieth", "carry", "carrying", "cart", "carved", "carving", "carvings", "cattle", "case", "casement", "cases", "cassia", "cast", "castaway", "castedst", "castest", "casteth", "casting", "castle", "castles", "catch", "catcheth", "caterpiller", "caterpillers", "candle", "candles", "candlestick", "candlesticks", "cane", "canker", "cankered", "cankerworm", "cannot", "canst", "captain", "captains", "captive", "captives", "captivity", "carbuncle", "carbuncles", "carcase", "care", "cared", "careful", "carefully", "carefulness", "careless", "carelessly", "cares", "carest", "caring", "carnal", "cab", "cabins", "cage", "cake", "cakes", "calamities", "calamity", "calamus", "caldron", "caldrons", "calkers", "call", "called", "calledst", "callest", "calling", "calm", "came", "camel", "camels", "camest", "camp", "camped", "camphire", "camps", "bush", "bushel", "bushes", "bushy", "busied", "business", "busy", "busybodies", "busybody", "butler", "butlers", "butlership", "butter", "buttocks", "buy", "buyer", "buyest", "buyeth", "byways", "byword", "breathing", "brimstone", "broided", "bruit", "bulrush", "bulrushes", "bulwarks", "bunch", "bunches", "bundle", "bundles", "burden", "burdened", "burdens", "burdensome", "burial", "buried", "buriers", "burn", "burned", "burneth", "burning", "burnings", "burnished", "burnt", "burst", "bursting", "bury", "burying", "buryingplace", "bereaveth", "besiege", "besieged", "betroth", "betrothed", "bind", "bindeth", "binding", "bit", "bite", "biteth", "bitten", "blesseth", "bolled", "bondservice", "booth", "booths", "bowmen", "brake", "brakest", "breath", "breathe", "breathed", "breatheth", "bear", "beard", "beards", "bearers", "bearest", "beareth", "bearing", "bears", "befall", "befallen", "befalleth", "befell", "behemoth", "behoved", "belong", "belonged", "belongest", "belongeth", "belonging", "beloved", "bereave", "bereaved", "backslidings", "bald", "baldness", "banquet", "banqueting", "banquetings", "baptism", "baptisms", "baptize", "baptized", "baptizest", "baptizeth", "baptizing", "bare", "barefoot", "barest", "barn", "barnfloor", "barns", "bason", "basons", "bdellium", "aul", "axes", "affect", "affected", "affecteth", "affectionately", "affectioned", "anointedst", "apothecaries", "apothecary", "assured", "assuredly", "asswage", "asswaged", "attentively", "avengeth", "avoiding", "avouched", "awakest", "awaking", "abba", "almighty", "anathema", "hungred", "alpha", "omega", "corban", "fare", "scourgeth", "abode", "abodest", "accord", "according", "accordingly", "affection", "affections", "alleluia", "amen", "amend", "amends", "ancient", "ancients", "anoint", "anointed", "anointest", "anointing", "attentive", "avenge", "avenged", "avenger", "avoid", "avoided", "await", "awake", "awaked", "awaketh", "awoke", "axe", "bull", "bulls", "bullock", "bullocks", 'sabaoth', 'gomorrah', 'gomorrha', 'esteem', 'esteemed', 'estimation', 'esteemeth', 'bestead', 'blaspheme', 'blasphemed', 'blasphemer', 'blasphemers', 'blasphemest', 'blasphemeth', 'blasphemies', 'blaspheming', 'blasphemous', 'blasphemously', 'blasphemy', 'blessedness', 'bough', 'boughs', 'hast', 'athirst', 'wast', 'aged', 'a', 'absent', 'abuse', 'advocate', 'calleth', 'careth', 'carcases', 'ceaseth', ...APPROVED_IPA_RULES.map(rule => rule.word), 'breeches', 'levi', 'leviticus', 'hadst', 'doth', 'clave', 'cleave', 'cleaveth', 'cloven', 'hoof', 'hoofs', 'cometh', 'comest', 'contemn', 'contemned', 'contemneth', 'contrite', 'cornet', 'cornets', 'cote', 'cotes', 'sheepcotes', 'counsellor', 'counsellors', 'countenance', 'countenances', 'covet', 'coveted', 'covetous', 'covetousness', 'covert', 'craved', 'craveth', 'creep', 'crept', 'crowned', 'crowns', 'mercies', 'crucify', 'crucified', 'cumbered', 'cumbereth', 'cumbrance', 'curse', 'cursed', 'curseth', 'cursing', 'cut', 'cutteth', 'cutting', 'dainty', 'dainties', 'damned', 'damnation', 'damnable', 'dare', 'durst', 'dearth', 'deceit', 'deceive', 'deceiveth', 'deceivers', 'deceived', 'decree', 'decrees', 'defile', 'defileth', 'defiled', 'defraud', 'defrauded', 'delight', 'delighteth', 'delivereth', 'delivered', 'deliverer', 'deliverance', 'corban', 'deny', 'denied', 'denying', 'depart', 'departed', 'departeth', 'departing', 'departure', 'despise', 'despised', 'despiseth', 'despising', 'desolate', 'desolation', 'devour', 'devoured', 'devoureth', 'diligent', 'diligently', 'diligence', 'discern', 'discerner', 'discerning', 'discomfited', 'disdained', 'disease', 'diseased', 'diseases', 'disfigure', 'disgrace', 'dish', 'dishes', 'dishonest', 'dishonesty', 'dishonour', 'dishonoureth', 'disobedience', 'disobedient', 'disobeyed', 'dispersed', 'dispersion', 'displeased', 'displeasure', 'dispose', 'disposed', 'dispute', 'disputing', 'disputings', 'disquieted', 'disquietness', 'dissension', 'dissensions', 'dissimulation', 'dissolve', 'dissolved', 'distaff', 'distance', 'distil', 'distinct', 'distress', 'distressed', 'distresses', 'distribute', 'distributing', 'distribution', 'diversities', 'divide', 'divided', 'divideth', 'dividing', 'divination', 'divinations', 'divine', 'diviners', 'division', 'divisions', 'divorce', 'divorced', 'doctrine', 'doctrines', 'doers', 'dogs', 'dominion', 'dominions', 'door', 'doors', 'doorposts', 'double', 'doubled', 'doubt', 'doubted', 'doubtful', 'doubting', 'doubtless', 'doves', 'down', 'downward', 'dowry', 'drag', 'dragon', 'dragons', 'dram', 'drams', 'drank', 'draw', 'drawers', 'draweth', 'drawing', 'drawn', 'dread', 'dreadful', 'dream', 'dreamed', 'dreamer', 'dreamers', 'dreameth', 'dreams', 'dregs', 'dress', 'dressed', 'drew', 'drink', 'divers', 'diverse', 'dove', 'earthen', 'drinkers', 'drinketh', 'drinking', 'drive', 'driven', 'driveth', 'drop', 'dropped', 'dropping', 'drops', 'drought', 'drove', 'drowned', 'drunk', 'drunkard', 'drunkards', 'drunken', 'drunkenness', 'dry', 'duke', 'dukes', 'dull', 'dumb', 'dung', 'dungeon', 'dust', 'duty', 'dwell', 'dwellers', 'dwellest', 'dwelleth', 'dwelling', 'dwellings', 'dwelt', 'eagle', 'eagles', 'ear', 'early', 'earnestly', 'ears', 'earth', 'earthly', 'earthquake', 'earthquakes', 'ease', 'eased', 'east', 'eastward', 'easy', 'eat', 'eaten', 'eater', 'eateth', 'eating', 'edge', 'edification', 'edified', 'edifieth', 'edify', 'edifying', 'effect', 'effectual', 'effectually', 'effeminate', 'egg', 'eggs', 'eight', 'eighteen', 'eighteenth', 'eighth', 'eighty', 'elder', 'elders', 'eldest', 'election', 'eleven', 'eleventh', 'elm', 'eloquence', 'eloquent', 'embalm', 'embalmed', 'embrace', 'embraced', 'embracing', 'emerald', 'emeralds', 'empty', 'emptied', 'encamp', 'encamped', 'encamping', 'enchantments', 'enchanters', 'end', 'earnest', 'either', 'elect', 'eared', 'even', 'exact', 'exacted', 'exaction', 'endeavour', 'endeavoured', 'endeavouring', 'ended', 'ending', 'endless', 'endure', 'endured', 'endureth', 'enduring', 'enemies', 'enemy', 'enmity', 'enlarge', 'enlarged', 'enlargement', 'enlighten', 'enlightened', 'enough', 'enquire', 'enquired', 'enquiry', 'enrich', 'enriched', 'ensample', 'ensamples', 'entangle', 'entangled', 'enter', 'entered', 'entereth', 'entering', 'entertain', 'entertained', 'entice', 'enticed', 'enticing', 'entire', 'entreat', 'entreated', 'entreaties', 'envy', 'envying', 'envyings', 'epistle', 'epistles', 'equal', 'equality', 'equally', 'equity', 'erect', 'error', 'errors', 'escape', 'escaped', 'especially', 'espied', 'espousals', 'espoused', 'established', 'establisheth', 'establish', 'establishment', 'estate', 'esteem', 'esteemed', 'estimation', 'eternal', 'eternity', 'eunuch', 'eunuchs', 'evening', 'eventide', 'ever', 'everlasting', 'every', 'everywhere', 'evidence', 'evident', 'evidently', 'evil', 'evildoers', 'evils', 'exalt', 'exalted', 'exaltedst', 'exaltest', 'exalteth', 'exalting', 'exhort', 'exhortation', 'exhorteth', 'exhorting', 'expedient', 'fail', 'failed', 'faileth', 'failing', 'examination', 'examine', 'examined', 'example', 'examples', 'exceed', 'exceeded', 'exceedeth', 'exceeding', 'exceedingly', 'excel', 'excellency', 'excellent', 'except', 'excepted', 'excess', 'exchange', 'exchangers', 'excommunicate', 'excused', 'executed', 'executing', 'execution', 'executioner', 'exercise', 'exercised', 'exile', 'exodus', 'expectation', 'expecting', 'expel', 'expelled', 'expense', 'experience', 'experiment', 'expired', 'exploit', 'exploits', 'expound', 'expounded', 'expressly', 'extending', 'extol', 'extolled', 'extortion', 'extortioner', 'extortioners', 'eye', 'eyes', 'eyebrows', 'eyelids', 'eyesalve', 'fable', 'fables', 'face', 'faces', 'fade', 'fadeth', 'faint', 'fainted', 'fainteth', 'fainthearted', 'faintness', 'fair', 'fairer', 'fairest', 'fairness', 'faith', 'faithful', 'faithfully', 'faithfulness', 'faithless', 'fall', 'fallen', 'fallest', 'falleth', 'falling', 'false', 'falsehood', 'falsely', 'fame', 'execute', 'express', 'fain', 'fallow', 'fare', 'familiars', 'scourgeth', 'doeth', 'hast', 'cometh', 'taketh', 'maketh', 'fast', 'fell', 'fat', 'fats', 'finer', 'fillet', 'fillets', 'filleted', 'fleshly', 'sitteth', 'folding', 'fool', 'foldeth', 'follow', 'followed', 'followeth', 'followers', 'following', 'folly', 'foolish', 'foolishly', 'foolishness', 'heaviness', 'folded', 'foot', 'footmen', 'footstool', 'forasmuch', 'forbear', 'forbeareth', 'forbad', 'forbid', 'forbidding', 'force', 'forced', 'forefathers', 'forehead', 'foreheads', 'foreign', 'foreigner', 'foreigners', 'foreknow', 'foreknew', 'foreknowledge', 'foreordained', 'forerunner', 'foresaw', 'foreseeth', 'foreseeing', 'ye', 'forget', 'forgetful', 'forgetfulness', 'forgetteth', 'forgive', 'forgiven', 'forgiveness', 'forgiveth', 'forgiving', 'forgat', 'forsaketh', 'arches', 'bestir', 'abideth', 'acceptation', 'awl', 'hateth', 'abase', 'abased', 'abasing', 'abated', 'abhor', 'abhorred', 'abhorrest', 'abhorreth', 'abhorring', 'abide', 'abiding', 'ability', 'abjects', 'able', 'aboard', 'abolish', 'abolished', 'abominable', 'abominably', 'abomination', 'abominations', 'abound', 'abounded', 'aboundeth', 'abounding', 'about', 'above', 'abroad', 'absence', 'abstain', 'abstinence', 'abundance', 'abundant', 'abundantly', 'abused', 'abusers', 'abusing', 'accept', 'acceptable', 'acceptably', 'acceptance', 'accepted', 'acceptest', 'accepteth', 'accepting', 'access', 'accompanied', 'accompany', 'accompanying', 'accomplish', 'accomplished', 'accomplishing', 'accomplishment', 'account', 'accounted', 'accounting', 'accounts', 'accursed', 'accusation', 'accuse', 'accused', 'accuser', 'accusers', 'accuseth', 'accusing', 'accustomed', 'acknowledge', 'acknowledged', 'acknowledgement', 'acknowledgeth', 'acknowledging', 'acquaint', 'acquaintance', 'acquainted', 'acquainting', 'acquit', 'acre', 'acres', 'act', 'actions', 'activity', 'acts', 'adamant', 'add', 'added', 'adder', 'adders', 'addeth', 'addicted', 'addition', 'additions', 'adjure', 'adjured', 'administered', 'administration', 'administrations', 'admiration', 'admired', 'admonish', 'admonished', 'admonishing', 'admonition', 'ado', 'adoption', 'adorn', 'adorned', 'adorneth', 'adorning', 'adulterer', 'adulterers', 'adulteress', 'adulteresses', 'adulteries', 'adulterous', 'adultery', 'advanced', 'advantage', 'advantaged', 'advantageth', 'adventure', 'adventured', 'adversaries', 'adversary', 'adversities', 'adversity', 'advertise', 'advice', 'advise', 'advised', 'advisement', 'afar', 'affairs', 'affinity', 'affirm', 'affirmed', 'afflict', 'afflicted', 'afflictest', 'affliction', 'afflictions', 'affording', 'affright', 'affrighted', 'afoot', 'afore', 'aforehand', 'aforetime', 'afraid', 'afresh', 'after', 'afternoon', 'afterward', 'afterwards', 'again', 'against', 'agate', 'agates', 'age', 'ages', 'ago', 'agone', 'agony', 'agree', 'agreed', 'agreement', 'agreeth', 'aground', 'ague', 'ah', 'aha', 'aided', 'ailed', 'aileth', 'air', 'alabaster', 'alarm', 'alas', 'albeit', 'algum', 'alien', 'alienate', 'alienated', 'aliens', 'alike', 'alive', 'all', 'alleging', 'allegory', 'allied', 'allow', 'allowance', 'allowed', 'alloweth', 'allure', 'almond', 'almonds', 'almost', 'alms', 'almsdeeds', 'almug', 'aloes', 'alone', 'along', 'aloof', 'aloud', 'already', 'also', 'altar', 'altars', 'alter', 'altered', 'altereth', 'although', 'altogether', 'alway', 'always', 'am', 'amazed', 'amazement', 'ambassador', 'ambassadors', 'ambassage', 'amber', 'ambush', 'ambushes', 'ambushment', 'ambushments', 'amerce', 'amethyst', 'amiable', 'amiss', 'among', 'amongst', 'amounting', 'an', 'ancestors', 'anchor', 'anchors', 'ancle', 'ancles', 'and', 'angel', 'angels', 'anger', 'angered', 'angle', 'angry', 'anguish', 'anon', 'another', 'answer', 'answerable', 'answered', 'answeredst', 'answerest', 'answereth', 'answering', 'answers', 'ant', 'antiquity', 'ants', 'anvil', 'any', 'apace', 'apart', 'apes', 'apiece', 'apostle', 'apostles', 'apostleship', 'apparel', 'apparelled', 'apparently', 'appeal', 'appealed', 'appear', 'appearance', 'appearances', 'appeared', 'appeareth', 'appearing', 'appease', 'appeased', 'appeaseth', 'appetite', 'apple', 'apples', 'applied', 'apply', 'appoint', 'appointed', 'appointeth', 'appointment', 'apprehend', 'apprehended', 'approach', 'approached', 'approacheth', 'approaching', 'approve', 'approved', 'approvest', 'approveth', 'approving', 'aprons', 'archangel', 'archer', 'archers', 'are', 'arguing', 'arguments', 'aright', 'arise', 'ariseth', 'arising', 'ark', 'arm', 'armed', 'armholes', 'armies', 'armour', 'armourbearer', 'armoury', 'arms', 'army', 'arose', 'array', 'arrayed', 'arrived', 'arrogancy', 'arrow', 'arrows', 'art', 'artillery', 'arts', 'as', 'ascend', 'ascended', 'ascendeth', 'ascending', 'ascent', 'ascribe', 'ascribed', 'ash', 'ashamed', 'ashes', 'aside', 'ask', 'asked', 'askest', 'asketh', 'asking', 'asleep', 'assault', 'assaulted', 'assay', 'assayed', 'assaying', 'assemble', 'assembled', 'assemblies', 'assembling', 'assembly', 'assent', 'assented', 'assigned', 'assist', 'astonied', 'astonished', 'astonishment', 'astray', 'astrologer', 'astrologers', 'asunder', 'at', 'ate', 'atonement', 'atonements', 'attain', 'attained', 'attend', 'attendance', 'attended', 'attending', 'attire', 'attired', 'audience', 'austere', 'author', 'authorities', 'authority', 'availeth', 'averse', 'aware', 'away', 'awe', 'axletrees', 'babbler', 'babbling', 'babblings', 'babe', 'babes', 'back', 'backbiters', 'backbiteth', 'backbiting', 'backbitings', 'backbone', 'backs', 'backside', 'backslider', 'backsliding', 'backward', 'bad', 'badest', 'badgers', 'badness', 'bag', 'bags', 'bake', 'baked', 'bakemeats', 'baken', 'baker', 'bakers', 'baketh', 'balance', 'balances', 'balancings', 'ball', 'balm', 'band', 'banded', 'bands', 'banished', 'banishment', 'bank', 'banks', 'banner', 'banners', 'bar', 'barbarian', 'barbarians', 'barbarous', 'barbed', 'barber', 'bark', 'barked', 'barley', 'barrel', 'barrels', 'barren', 'barrenness', 'bars', 'base', 'baser', 'bases', 'basest', 'basket', 'baskets', 'bastard', 'bastards', 'bat', 'bath', 'bathe', 'bathed', 'baths', 'bats', 'battered', 'battering', 'battle', 'battlement', 'battlements', 'battles', 'bay', 'be', 'beacon', 'beam', 'beams', 'beans', 'beast', 'beasts', 'beat', 'beaten', 'beatest', 'beateth', 'beating', 'beauties', 'beautiful', 'beautify', 'beauty', 'became', 'becamest', 'because', 'beckoned', 'beckoning', 'become', 'becometh', 'bed', 'bedchamber', 'beds', 'bedstead', 'bee', 'been', 'bees', 'beetle', 'beeves', 'before', 'beforehand', 'beforetime', 'beg', 'began', 'begat', 'beget', 'begettest', 'begetteth', 'beggar', 'beggarly', 'begged', 'begging', 'begin', 'beginnest', 'beginning', 'beginnings', 'begotten', 'beguile', 'beguiled', 'beguiling', 'begun', 'behalf', 'behave', 'behaved', 'behaveth', 'behaviour', 'beheaded', 'beheld', 'behind', 'behold', 'beholdest', 'beholdeth', 'beholding', 'being', 'bekah', 'belch', 'belied', 'belief', 'believe', 'believed', 'believers', 'believest', 'believeth', 'believing', 'bell', 'bellies', 'bellow', 'bellows', 'bells', 'belly', 'bemoan', 'bemoaned', 'bemoaning', 'benches', 'bend', 'bendeth', 'bending', 'beneath', 'benefactors', 'benefit', 'benefits', 'benevolence', 'bent', 'berries', 'beryl', 'beseech', 'beseeching', 'beset', 'beside', 'besides', 'besom', 'besought', 'best', 'bestow', 'bestowed', 'bethink', 'betimes', 'betray', 'betrayed', 'betrayers', 'betrayest', 'betrayeth', 'better', 'bettered', 'between', 'betwixt', 'bewail', 'bewailed', 'bewaileth', 'beware', 'bewitched', 'bewray', 'bewrayeth', 'beyond', 'bid', 'bidden', 'biddeth', 'bidding', 'bier', 'bill', 'billows', 'bird', 'birds', 'birth', 'birthday', 'birthright', 'bishop', 'bishoprick', 'bishops', 'bits', 'bitter', 'bitterly', 'bittern', 'bitterness', 'black', 'blacker', 'blackish', 'blackness', 'blade', 'blains', 'blame', 'blamed', 'blameless', 'blast', 'blasted', 'blasting', 'blaze', 'bleating', 'bleatings', 'blemish', 'blemishes', 'bless', 'blessest', 'blessing', 'blessings', 'blew', 'blind', 'blinded', 'blindeth', 'blindfolded', 'blindness', 'blood', 'bloodguiltiness', 'bloodthirsty', 'bloody', 'bloomed', 'blossom', 'blossomed', 'blossoms', 'blot', 'blotted', 'blotteth', 'blotting', 'blow', 'bloweth', 'blowing', 'blown', 'blue', 'blueness', 'blunt', 'blush', 'boar', 'board', 'boards', 'boast', 'boasted', 'boasters', 'boastest', 'boasteth', 'boasting', 'boastings', 'boat', 'boats', 'bodies', 'bodily', 'body', 'boil', 'boiled', 'boiling', 'boils', 'boisterous', 'bold', 'boldly', 'boldness', 'bolster', 'bolt', 'bolted', 'bond', 'bondage', 'bondmaid', 'bondmaids', 'bondman', 'bondmen', 'bonds', 'bondservant', 'bondwoman', 'bondwomen', 'bone', 'bones', 'bonnets', 'book', 'books', 'booties', 'booty', 'border', 'borders', 'bore', 'bored', 'born', 'borne', 'borrow', 'borrowed', 'borrower', 'borroweth', 'bosom', 'bosses', 'botch', 'both', 'bottle', 'bottles', 'bottom', 'bottomless', 'bottoms', 'bought', 'bound', 'bounds', 'bountiful', 'bountifully', 'bountifulness', 'bounty', 'bowels', 'bowl', 'bowls', 'bowshot', 'box', 'boy', 'boys', 'bracelet', 'bracelets', 'bramble', 'brambles', 'branch', 'branches', 'brand', 'brandish', 'brands', 'brass', 'bravery', 'brawler', 'brawlers', 'brawling', 'bray', 'brayed', 'breach', 'breaches', 'bread', 'breadth', 'break', 'breaker', 'breakest', 'breaketh', 'breaking', 'breakings', 'breast', 'breastplate', 'breastplates', 'breasts', 'bred', 'breed', 'breeding', 'brethren', 'bribe', 'bribery', 'bribes', 'brick', 'bricks', 'bride', 'bridechamber', 'bridegroom', 'bridle', 'bridles', 'bridleth', 'briefly', 'brier', 'briers', 'brigandine', 'brigandines', 'bright', 'brightness', 'brim', 'bring', 'bringers', 'bringest', 'bringeth', 'bringing', 'brink', 'broad', 'broader', 'broidered', 'broiled', 'broken', 'brokenfooted', 'brokenhanded', 'brokenhearted', 'brook', 'brooks', 'broth', 'brother', 'brotherhood', 'brotherly', 'brothers', 'brought', 'broughtest', 'brow', 'brown', 'bruise', 'bruised', 'bruises', 'bruising', 'brute', 'brutish', 'bucket', 'buckets', 'buckler', 'bucklers', 'bud', 'buds', 'build', 'builded', 'buildedst', 'builder', 'builders', 'buildest', 'buildeth', 'building', 'buildings', 'built', 'anise', 'appertain', 'appertained', 'appertaineth', 'apt', 'artificer', 'artificers', 'ass', 'asses', 'asp', 'asps', 'antichrist', 'antichrists', 'assurance', 'assure', 'attent', 'aunt', 'augment', 'avenging', 'athirst']);
for (const word of ['espy', 'estimate', 'estimations', 'evermore', 'evilfavouredness', 'executedst', 'expressed', 'extreme', 'eyed']) approvedWords.add(word);
for (const word of ["familiar","families","family","famine","famished","famous","fashion","fashioned","fasted","fasten","fastened","fatfleshed","father","fatherless","fathers","fatlings","fatness","fault","faults","favourable","favoured","fear","feared","fearest","fearful","fearing","feast","feasts","feathers","feeble","feebler","feed","feeding","feel","feet","feigned","fellow","fellows","fellowship","felt","female","fenced","ferret","fetch","fetched","fetcheth","fetcht","fetters","fever","fewer","fewest","fewness","field","fields","fierce","fierceness","fiery","fifteen","fifteenth","fifth"]) approvedWords.add(word);
for (const word of ["fifties","fiftieth","fifty","fight","fighteth","fighting","figs","figure","file","fill","filled","filledst","find","findest","findeth","finding","fine","finger","finish","finished","fins","fire","firebrand","firebrands","firepans","firm","firmament","first","firstborn","firstfruit","firstfruits","firstling","firstlings","firstripe","fish","fishes","fist","five","flags","flame","flaming","flanks","flat","flax","flay","flea","fled","fleddest","flee","fleece","fleeing","flesh","fleshhook","fleshhooks","flew","flies","flieth","flight","flint","flinty","flock","flocks","flood","floods","floor"]) approvedWords.add(word);
for (const word of ["flour","flowed","flower","flowers","flowing","fluttereth","flying","foal","foals","folds","folk","followedst","food","forbare","forbidden","forcing","ford","fords","forefront","foremost","forepart","foreskin","foreskins","forest","forgot","forgotten","forks","form","formed","former","forsake","forsaken","forsook","forth","fortieth","fortify","forty","forward","fought","found","foundation","foundations","founder","fountain","fountains","four","fourscore","foursquare","fourteen","fourteenth","fourth","fowl","fowls","foxes","frame","frankincense","fray","freckled","free","freed","freedom","freely","freewill","fresh","fret"]) approvedWords.add(word);
for (const word of ["fretting","fried","friend","friendly","friends","fringe","fringes","frogs","frontlets","frost","froward","fruit","fruitful","fruits","fryingpan","fugitive","fugitives","fulfil","fulfilled","full","fully","fulness","furnace","furnish","furniture","further","furthermore","fury","gain","galbanum","gall","garden","gardens","garlick","garment","garments","garrison","gate","gates","gather","gathered","gatherest","gathereth","gathering","gave","gavest","gaze","gender","generation","generations","gerah","gerahs","getting","ghost","giants","gier","gift","gifts","given","givest","giveth","giving","glad","gladness","glean","gleaned","gleaning","gleanings","glede","glittering","glorified","glorious","gloriously","glory","glutton"]) approvedWords.add(word);
for (const word of ["goad","goads","goat","goats","gods","goest","goeth","going","goings","gold","golden","gone","good","goodlier","goodliest","goodly","goodness","goods","gopher","gore","gored","gotten","governor","governors","grace","gracious","graciously","grant","grape","grapes","grass","grasshopper","grasshoppers","grave","graven","graves","graving","gray","grayheaded","great","greater","greatly","greatness","greaves","green","greenish","greet","grew","grief","grieve","grieved","grieveth","grievous","grind","grisled","groaning","groanings","grope","gropeth","ground","grove","groves","grow","groweth","grown","grudge","guard","guided","guiding","guile","guilt","guiltiness","guiltless","guilty","gutters"]) approvedWords.add(word);
for (const word of ["habergeon","habitation","habitations","haft","hail","hailstones","hair","hairs","hairy","half","hallow","halted","hammer","hand","handbreadth","handful","handfuls","handle","handmaid","handmaidens","handmaids","hands","hang","hanged","hanging","hangings","haply","happen","happened","hard","harden","hardened","hardly","hare","harlot","harm","harnessed","harp","hart","harvest","haste","hasted","hastened","hastily","hate","hated","hating","hatred","haunt","having","hawk","hazel","head","heads","heal","healed","healeth","health","heap","heaps","hear","heard","heardest","hearest","heareth","hearing","hearken","hearkened"]) approvedWords.add(word);
for (const word of ['sow','separate','subject','decrease','convert','increase','produce','recount']) approvedWords.add(word);
// A01 listener approval protects original spellings from automatic suffix splitting.
for (const word of ["judgeth", "humbleth", "sayest", "stirreth"]) approvedWords.add(word);
// Explicit original spelling across all contexts, including Psalm 119.
approvedWords.add("commandments");
export const APPROVED_WORDS = [...approvedWords].sort();
export const isApprovedWord = (word: string) => approvedWords.has(word.toLowerCase());
const rulesByWord = new Map<string, Array<{ipa: string; before: RegExp | null; after: RegExp | null}>>();
for (const rule of APPROVED_IPA_RULES) {
  const rules = rulesByWord.get(rule.word) ?? [];
  rules.push({ipa: rule.ipa, before: rule.before ? new RegExp(rule.before, 'i') : null,
    after: rule.after ? new RegExp(rule.after, 'i') : null});
  rulesByWord.set(rule.word, rules);
}
export function approvedIpaFor(word: string, before: string, after: string): string | undefined {
  return rulesByWord.get(word.toLowerCase())?.find(rule =>
    (!rule.before || rule.before.test(before)) && (!rule.after || rule.after.test(after)))?.ipa;
}
export const APPROVED_CONTEXT_REVISION = 'p61';
export const needsGomorrahOrPoureth = (text: string) => /\b(?:gomorrah|gomorrha|poureth)\b/i.test(text);
export const needsProphecyRecording = (text: string) => /\b(?:prophecy|prophecies|prophesy|prophesied|prophesieth|prophesying|prophesyings)\b/i.test(text);
export const needsBFamilyRecording = (text: string) => /\b(?:bestead|brickkiln|buffet|buffeted|blasphemy|blasphemies|blaspheme|blasphemed|blasphemest|blasphemeth|blaspheming|blasphemer|blasphemers|blasphemous|blasphemously)\b/i.test(text);
export const needsApprovedContextRecording = (text: string) =>
  needsProphecyRecording(text) || needsBFamilyRecording(text) || needsGomorrahOrPoureth(text) || /\b(?:blessed|excuse|athirst|assurance|assure|attent|aunt|augment|avenging|asp|asps|anise|appertain|appertained|appertaineth|apt|artificer|artificers|ass|asses|abideth|acceptation|awl|hateth|arches|bestir|wound|tear|tears|heaviness|dealeth|sitteth|fleeth|floweth|scourgeth|doeth|hast|cometh|taketh|maketh|fadeth|fillet|fillets|filleted|selah|jubile|marketh|imputeth|hallowed|ephah|ewe|ewes|err|erred|ye|yea|eschew|eschewed|escheweth|ensign|ensigns|esteem|esteemed|esteemeth|esteeming|estimation)\b|\bI\s+John(?:,\s+who|\s+saw)\b|\btheir\s+deserts?\b/i.test(text);
