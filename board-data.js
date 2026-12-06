/* Oxford Game board data and pure network calculations.
 * This file deliberately has no dependency on the live game state or DOM.
 */
(function (root) {
  'use strict';
  const SWITCH_PENALTY = 3.5;
  const BLOCKER_DETOUR_COST = 9.0;
    const LINES = {
      red: { id: "red", name: "Red Line", color: "#c83737" },
      green: { id: "green", name: "Green Line", color: "#2d7a4d" },
      brown: { id: "brown", name: "Brown Line", color: "#7c4d3a" },
      black: { id: "black", name: "Black Line", color: "#22252a" },
      magenta: { id: "magenta", name: "Pink Line", color: "#9e2a6b" },
      yellow: { id: "yellow", name: "Yellow Line", color: "#f0d000" },
      blue: { id: "blue", name: "Blue Line", color: "#1d6fa5" },
      purple: { id: "purple", name: "Purple Line", color: "#9b70ff" },
      orange: { id: "orange", name: "Orange Line", color: "#eb9824" }
    };

    const STATIONS = [
      { id: "st_hughs", name: "St Hugh's", x: 490, y: 100, type: "destination", desc: "Founded in 1886 by Elizabeth Wordsworth, St Hugh's boasts 14.5 acres of tranquil gardens in North Oxford." },
      { id: "st_marg_e", name: "St Margaret's Road East", x: 550, y: 100, type: "square" },
      { id: "st_antonys", name: "St Antony's", x: 430, y: 140, type: "destination", desc: "Oxford's renowned postgraduate college specialising in international relations, global history, and area studies." },
      { id: "st_annes", name: "St Anne's", x: 430, y: 220, type: "destination", desc: "Evolved from the 1879 Society of Oxford Home-Students, championing women's higher education." },
      { id: "green_templeton", name: "Green Templeton", x: 430, y: 300, type: "interchange", desc: "Home to the 18th-century Radcliffe Observatory tower inspired by the ancient Tower of the Winds in Athens." },
      { id: "radcliffe_obs", name: "Radcliffe Observatory Qtr", x: 370, y: 300, type: "destination", desc: "Historic academic quarter centred on the 1772 Radcliffe Observatory and Mathematical Institute." },
      { id: "jericho_health", name: "Jericho Health Centre", x: 310, y: 300, type: "square", desc: "Local GP surgery in Jericho—the essential destination whenever Freshers' Flu strikes!" },
      { id: "oup", name: "Oxford University Press", x: 250, y: 360, type: "destination", desc: "The world's largest university press, printing Bibles, academic journals, and the Oxford English Dictionary." },
      { id: "wellington_sq", name: "Wellington Square", x: 310, y: 420, type: "destination", desc: "Leafy Georgian garden square housing central University administrative offices." },
      { id: "gds_jericho", name: "G&D's (Jericho)", x: 370, y: 420, type: "square", desc: "George & Davis' original Little Clarendon Street ice-cream café, serving homemade Oxford flavours since 1992." },
      { id: "somerville", name: "Somerville", x: 430, y: 420, type: "interchange", desc: "Founded in 1879 as a non-denominational women's college; alma mater of Margaret Thatcher, Indira Gandhi, and Dorothy Hodgkin." },
      { id: "worcester", name: "Worcester", x: 250, y: 540, type: "destination", desc: "Celebrated for its 26 acres of lakeside gardens, sports fields, and medieval 'cottages' row." },
      { id: "ashmolean", name: "Ashmolean Museum", x: 370, y: 540, type: "destination", desc: "Britain's first public museum, founded in 1683 to house Elias Ashmole's cabinet of curiosities." },
      { id: "st_cross", name: "St Cross", x: 430, y: 500, type: "destination", desc: "Postgraduate college established in 1965 on St Giles' just north of the Ashmolean." },
      { id: "st_johns", name: "St John's", x: 430, y: 580, type: "destination", desc: "Founded in 1555 by Sir Thomas White; famous for its Canterbury Quadrangle and expansive gardens." },
      { id: "station", name: "Oxford Station", x: 70, y: 660, type: "interchange", desc: "Opened in 1852 on the Great Western Railway, linking Oxford to London Paddington and the Midlands." },
      { id: "gloucester_green", name: "Gloucester Green", x: 310, y: 660, type: "destination", desc: "Historic market square and coach terminus bustling with street-food stalls every Wednesday and Thursday." },
      { id: "oxford_castle", name: "Oxford Castle", x: 150, y: 740, type: "destination", desc: "11th-century Norman motte-and-bailey castle and Saxon St George's Tower." },
      { id: "st_peters", name: "St Peter's", x: 310, y: 780, type: "interchange", desc: "Founded in 1929 on New Inn Hall Street; became a full Oxford college in 1961." },
      { id: "nuffield", name: "Nuffield", x: 230, y: 820, type: "destination", desc: "Postgraduate social sciences college founded in 1937 by Lord Nuffield (William Morris)." },
      { id: "westgate", name: "Westgate Shopping Centre", x: 310, y: 960, type: "destination", desc: "Oxford's flagship shopping gallery with a rooftop terrace overlooking the dreaming spires." },
      { id: "pembroke", name: "Pembroke", x: 390, y: 1060, type: "destination", desc: "Founded in 1624; counts Dr Samuel Johnson and J.R.R. Tolkien among its celebrated members." },
      { id: "balliol", name: "Balliol", x: 490, y: 660, type: "destination", desc: "Founded c. 1263; famed for its political alumni and historic rivalry with neighbouring Trinity College." },
      { id: "trinity", name: "Trinity", x: 610, y: 660, type: "destination", desc: "Founded in 1555 on the site of Durham College, entered through its iconic Broad Street gates." },
      { id: "sheldonian", name: "Sheldonian", x: 730, y: 660, type: "interchange", desc: "Designed by Christopher Wren (1669); ceremonial heart of the University where matriculation and graduation take place." },
      { id: "oxford_union", name: "Oxford Union", x: 370, y: 780, type: "destination", desc: "World-famous debating society founded in 1823 on Frewin Court." },
      { id: "covered_market", name: "Covered Market", x: 490, y: 780, type: "destination", desc: "Historic indoor market opened in 1774, beloved for artisanal bakers, florists, and milkshakes." },
      { id: "cornmarket", name: "Cornmarket Street", x: 430, y: 780, type: "square" },
      { id: "exeter", name: "Exeter", x: 550, y: 690, type: "destination", desc: "Founded in 1314; boasts a magnificent Gothic Revival chapel inspired by Sainte-Chapelle in Paris." },
      { id: "jesus", name: "Jesus", x: 550, y: 750, type: "destination", desc: "Founded in 1571 by Elizabeth I, maintaining strong historical and cultural ties with Wales." },
      { id: "lincoln", name: "Lincoln", x: 550, y: 860, type: "destination", desc: "Founded in 1427; former home of Methodist founder John Wesley and children's author Dr Seuss." },
      { id: "hertford", name: "Hertford", x: 730, y: 720, type: "destination", desc: "Iconic for its Venetian-style Bridge of Sighs spanning New College Lane." },
      { id: "bodleian", name: "Bodleian", x: 730, y: 780, type: "interchange", desc: "One of Europe's oldest libraries (1602), holding over 13 million printed items and the Radcliffe Camera." },
      { id: "brasenose", name: "Brasenose", x: 730, y: 840, type: "destination", desc: "Named after its 12th-century bronze sanctuary door-knocker preserved above High Table." },
      { id: "sq_radcliffe", name: "Radcliffe Square", x: 730, y: 870, type: "square" },
      { id: "queen_st", name: "Queen Street", x: 310, y: 900, type: "square" },
      { id: "carfax", name: "Carfax Tower", x: 430, y: 900, type: "square" },
      { id: "high_st", name: "High St", x: 550, y: 900, type: "square" },
      { id: "all_souls", name: "All Souls'", x: 770, y: 900, type: "destination", desc: "Unique fellowship-only college with no undergraduate students, founded in 1438 by Henry VI." },
      { id: "oriel", name: "Oriel", x: 640, y: 940, type: "interchange", desc: "Royal foundation (1326) on Oriel Square, featuring a distinctive Dutch-gabled front quadrangle." },
      { id: "corpus_christi", name: "Corpus Christi", x: 640, y: 980, type: "destination", desc: "Founded in 1517; famous for the 1581 Pelican Sundial standing in its front quad." },
      { id: "merton", name: "Merton", x: 780, y: 980, type: "destination", desc: "Founded in 1264; home to Mob Quad and the world's oldest continuously functioning library." },
      { id: "exam_sch", name: "Examination Schools", x: 890, y: 940, type: "square" },
      { id: "university_col", name: "University", x: 810, y: 900, type: "destination", desc: "Claims a tradition of foundation in 872 by King Alfred; houses the marble Shelley Memorial." },
      { id: "queens", name: "Queen's", x: 890, y: 900, type: "interchange", desc: "Founded in 1341 in honour of Queen Philippa of Hainault, showcasing a grand Palladian front quad." },
      { id: "st_edmund_hall", name: "St Edmund Hall", x: 890, y: 820, type: "destination", desc: "Affectionately known as 'Teddy Hall', the last surviving medieval academic hall in Oxford." },
      { id: "bridge_sighs", name: "Bridge of Sighs", x: 730, y: 750, type: "square" },
      { id: "new_college", name: "New", x: 890, y: 660, type: "interchange", desc: "Founded in 1379 by William of Wykeham; its gardens are bounded by Oxford's medieval city wall." },
      { id: "town_hall", name: "Town Hall", x: 430, y: 980, type: "interchange", desc: "Victorian civic landmark on St Aldate's housing the Museum of Oxford and grand assembly rooms." },
      { id: "christ_church", name: "Christ Church", x: 430, y: 1020, type: "destination", desc: "Founded by Cardinal Wolsey and Henry VIII; its chapel serves as Oxford's Cathedral and inspired Hogwarts' Great Hall." },
      { id: "gds_south", name: "G&D's (St Aldate's)", x: 430, y: 1060, type: "square", desc: "George & Davis' St Aldate's ice-cream parlour just south of Christ Church Meadow." },
      { id: "head_of_river", name: "Head of the River", x: 430, y: 1180, type: "interchange", desc: "Historic waterside pub beside Folly Bridge where Oxford college rowing crews celebrate." },
      { id: "hinksey_pool", name: "Hinksey Outdoor Pool", x: 430, y: 1300, type: "destination", desc: "Heated Art Deco outdoor lido opened in 1934 in South Oxford." },
      { id: "university_parks", name: "University Parks", x: 550, y: 260, type: "interchange", desc: "70 acres of riverside parkland and cricket grounds along the River Cherwell." },
      { id: "keble", name: "Keble", x: 730, y: 380, type: "destination", desc: "Famous for William Butterfield's vibrant polychromatic Victorian brickwork." },
      { id: "university_museum", name: "University Museum", x: 730, y: 500, type: "destination", desc: "Neo-Gothic Natural History Museum where the famous 1860 Huxley–Wilberforce evolution debate occurred." },
      { id: "wadham", name: "Wadham", x: 730, y: 580, type: "destination", desc: "Founded in 1610; meetings of its experimental philosophy club led to the founding of the Royal Society." },
      { id: "mansfield", name: "Mansfield", x: 890, y: 540, type: "destination", desc: "Moved from Birmingham to Oxford in 1886, famed for its Victorian Gothic chapel and quad." },
      { id: "harris_manchester", name: "Harris Manchester", x: 890, y: 620, type: "destination", desc: "Dedicated exclusively to mature students aged 21 and over, situated on Mansfield Road." },
      { id: "north_walk", name: "North Walk", x: 730, y: 200, type: "square" },
      { id: "pavilion", name: "Pavilion", x: 910, y: 340, type: "destination", desc: "Historic cricket pavilion in University Parks designed by Sir Thomas Jackson." },
      { id: "linacre", name: "Linacre", x: 970, y: 560, type: "destination", desc: "International postgraduate college on St Cross Road named after Renaissance humanist Thomas Linacre." },
      { id: "wolfson", name: "Wolfson", x: 1060, y: 80, type: "destination", desc: "Modernist riverside graduate college spanning both banks of the River Cherwell." },
      { id: "lmh", name: "Lady Margaret Hall", x: 1060, y: 200, type: "interchange", desc: "Oxford's first women's college (1878), nestled in leafy gardens beside the Cherwell." },
      { id: "tennis", name: "Uni Parks Tennis Courts", x: 970, y: 420, type: "square" },
      { id: "st_catherines", name: "St Catherine's", x: 1060, y: 620, type: "interchange", desc: "Arne Jacobsen's Grade I-listed modernist masterpiece beside the River Cherwell." },
      { id: "magdalen", name: "Magdalen", x: 1005, y: 920, type: "interchange", desc: "Renowned for Magdalen Tower, May Morning choir singing, and its private deer park." },
      { id: "gds_east", name: "G&D's (Cowley Rd)", x: 1080, y: 940, type: "square", desc: "George & Davis' East Oxford branch just across Magdalen Bridge on Cowley Road." },
      { id: "st_hildas", name: "St Hilda's", x: 1010, y: 1010, type: "destination", desc: "Founded in 1893 on the eastern bank of the River Cherwell with scenic punt moorings." },
      { id: "botanical_gardens", name: "Botanical Gardens", x: 895, y: 1040, type: "destination", desc: "Founded in 1621, the oldest botanic garden in Great Britain." },
      { id: "cricket_island", name: "Cricket Pitch Island", x: 840, y: 1100, type: "square" },
      { id: "boathouse_island", name: "Boathouse Island", x: 730, y: 1220, type: "interchange", desc: "The beating heart of Oxford college rowing during Torpids and Summer Eights regattas." },
      { id: "isis", name: "Isis Towpath", x: 510, y: 1180, type: "square" },
      { id: "longbridges", name: "Longbridges", x: 850, y: 1300, type: "destination", desc: "Scenic footbridges and river bathing meadow along the Thames towpath." },
      { id: "plantation_rd", name: "Plantation Road", x: 430, y: 180, type: "square" },
      { id: "st_marg_w", name: "St Margaret's Road West", x: 430, y: 100, type: "square" },
      { id: "park_town", name: "Park Town", x: 550, y: 140, type: "square" },
      { id: "canterbury_rd", name: "Canterbury Road", x: 550, y: 180, type: "square" },
      { id: "norham_rd", name: "Norham Road", x: 550, y: 220, type: "square" },
      { id: "said", name: "Said Business School", x: 130, y: 660, type: "square" },
      { id: "rewley_rd", name: "Rewley Road", x: 190, y: 660, type: "square" },
      { id: "hythe_br", name: "Hythe Bridge Street", x: 250, y: 660, type: "square" },
      { id: "george_st", name: "George Street", x: 370, y: 660, type: "square" },
      { id: "mary_mags", name: "St Mary Magdalen", x: 430, y: 620, type: "square" },
      { id: "broad_turl", name: "Broad Street / Turl Street", x: 550, y: 660, type: "square" },
      { id: "blackwells", name: "Blackwells", x: 670, y: 660, type: "square" },
      { id: "turl_st_n", name: "Turl Street North", x: 550, y: 720, type: "square" },
      { id: "turl_st", name: "Turl Street", x: 550, y: 780, type: "square" },
      { id: "northgate", name: "St Michael at the North Gate", x: 430, y: 720, type: "square" },
      { id: "golden_cross", name: "Golden Cross", x: 430, y: 840, type: "square" },
      { id: "magd_st", name: "Magdalen Street", x: 430, y: 660, type: "square" },
      { id: "walton_st", name: "Walton Street", x: 250, y: 300, type: "square" },
      { id: "l_clarendon_st", name: "Little Clarendon Street", x: 250, y: 420, type: "square" },
      { id: "randolph", name: "The Randolph Hotel", x: 430, y: 540, type: "square" },
      { id: "beaumont_st", name: "Beaumont Street", x: 310, y: 540, type: "square" },
      { id: "oratory", name: "Oxford Oratory", x: 430, y: 360, type: "square" },
      { id: "observatory_st", name: "Observatory Street", x: 430, y: 260, type: "square" },
      { id: "st_giles", name: "St Giles", x: 460, y: 380, type: "square" },
      { id: "stats", name: "Stats Department", x: 490, y: 340, type: "square" },
      { id: "banbury_rd", name: "Banbury Road", x: 520, y: 300, type: "square" },
      { id: "north_walk_w", name: "North Walk West", x: 610, y: 200, type: "square" },
      { id: "parks_rd_n", name: "Parks Road North", x: 640, y: 320, type: "square" },
      { id: "parks_rd", name: "Parks Road", x: 730, y: 440, type: "square" },
      { id: "parks_rd_s", name: "Parks Road South", x: 730, y: 540, type: "square" },
      { id: "kings_arms", name: "King's Arms", x: 730, y: 620, type: "square" },
      { id: "turl_st_s", name: "Turl Street South", x: 550, y: 820, type: "square" },
      { id: "st_aldates", name: "St Aldate's", x: 430, y: 940, type: "square" },
      { id: "police", name: "Police Station", x: 430, y: 1120, type: "square" },
      { id: "newinnhall", name: "New Inn Hall Street", x: 310, y: 720, type: "square" },
      { id: "bonn_sq", name: "Bonn Square", x: 310, y: 840, type: "square" },
      { id: "story_mus", name: "Story Museum", x: 350, y: 1060, type: "square" },
      { id: "ebbes", name: "St Ebbe's Church", x: 310, y: 1020, type: "square" },
      { id: "park_end_st", name: "Park End Street", x: 110, y: 700, type: "square" },
      { id: "castle_q", name: "Castle Quarter", x: 190, y: 780, type: "square" },
      { id: "new_rd", name: "New Road", x: 270, y: 860, type: "square" },
      { id: "queen_st_e", name: "Queen Street East", x: 370, y: 900, type: "square" },
      { id: "wheatsheaf", name: "Wheatsheaf Yard", x: 490, y: 900, type: "square" },
      { id: "king_ed_st", name: "King Edward Street", x: 640, y: 900, type: "square" },
      { id: "catte_st", name: "Catte Street", x: 730, y: 690, type: "square" },
      { id: "rad_cam", name: "Radcliffe Camera", x: 730, y: 810, type: "square" },
      { id: "uni_church", name: "University Church", x: 730, y: 900, type: "square" },
      { id: "logic_ln", name: "Logic Lane", x: 850, y: 900, type: "square" },
      { id: "ql", name: "Queen's Lane Cafe", x: 890, y: 860, type: "square" },
      { id: "queens_lane", name: "Queen's Lane", x: 850, y: 780, type: "square" },
      { id: "new_coll_ln", name: "New College Lane", x: 790, y: 780, type: "square" },
      { id: "merton_st", name: "Merton Street", x: 850, y: 980, type: "square" },
      { id: "blue_boar", name: "Blue Boar Street", x: 500, y: 980, type: "square" },
      { id: "bear_ln", name: "Bear Lane", x: 570, y: 980, type: "square" },
      { id: "magpie_ln", name: "Magpie Lane", x: 710, y: 980, type: "square" },
      { id: "abingdon_rd", name: "Abingdon Road", x: 430, y: 1240, type: "square" },
      { id: "chch_meadow", name: "Christchurch Meadow", x: 590, y: 1180, type: "square" },
      { id: "boat_bridge", name: "Boathouse Bridge", x: 670, y: 1180, type: "square" },
      { id: "greenbanks", name: "Greenbanks", x: 790, y: 1260, type: "square" },
      { id: "high_st_e", name: "High Street East", x: 930, y: 900, type: "square" },
      { id: "rose_ln", name: "Rose Lane", x: 970, y: 900, type: "square" },
      { id: "st_clems", name: "St Clement's", x: 1040, y: 940, type: "square" },
      { id: "mcs", name: "Magdalen College School", x: 1040, y: 980, type: "square" },
      { id: "zigzags", name: "Zig-zags", x: 785, y: 1160, type: "square" },
      { id: "punt", name: "Punt Hire", x: 950, y: 980, type: "square" },
      { id: "deer_park", name: "Deer Park", x: 1060, y: 860, type: "square" },
      { id: "longwall_s", name: "Longwall Street South", x: 970, y: 820, type: "square" },
      { id: "holywell_st", name: "Holywell Street", x: 970, y: 660, type: "square" },
      { id: "longwall_n", name: "Longwall Street North", x: 970, y: 740, type: "square" },
      { id: "uni_club", name: "University Club", x: 890, y: 580, type: "square" },
      { id: "mansfield_rd", name: "Mansfield Road", x: 890, y: 500, type: "square" },
      { id: "rhodes", name: "Rhodes House", x: 810, y: 500, type: "square" },
      { id: "s_parks_rd", name: "South Parks Road", x: 970, y: 500, type: "square" },
      { id: "manor_rd", name: "Manor Road", x: 970, y: 620, type: "square" },
      { id: "holywell_ford", name: "Holywell Ford", x: 1060, y: 740, type: "square" },
      { id: "thorn_walk", name: "Thorn Walk", x: 850, y: 260, type: "square" },
      { id: "north_walk_e", name: "North Walk East", x: 850, y: 200, type: "square" },
      { id: "norham_gard", name: "Norham Gardens", x: 955, y: 200, type: "square" },
      { id: "duck_pond", name: "Duck Pond", x: 1060, y: 340, type: "square" },
      { id: "parsons", name: "Parsons' Pleasure", x: 1060, y: 480, type: "square" },
      { id: "cherwell_boat", name: "Cherwell Boathouse", x: 1060, y: 140, type: "square" },
      { id: "holywell_mus", name: "Holywell Music Room", x: 785, y: 660, type: "square" },
      { id: "tuck_shop", name: "Alternative Tuck Shop", x: 835, y: 660, type: "square" },
      { id: "brasenose_ln", name: "Brasenose Lane", x: 640, y: 780, type: "square" }
    ];

    const LINE_ROUTES = {
      black: [["hinksey_pool", "abingdon_rd", "head_of_river", "police", "gds_south", "christ_church", "town_hall", "st_aldates", "carfax", "golden_cross", "cornmarket", "northgate", "magd_st", "mary_mags", "st_johns", "randolph", "st_cross", "somerville", "oratory", "green_templeton", "observatory_st", "st_annes", "plantation_rd", "st_antonys", "st_marg_w", "st_hughs", "st_marg_e", "park_town", "canterbury_rd", "norham_rd", "university_parks", "banbury_rd", "stats", "st_giles", "somerville"]],
      red: [
        ["station", "park_end_st", "oxford_castle", "castle_q", "nuffield", "new_rd", "queen_st", "queen_st_e", "carfax", "wheatsheaf", "high_st", "king_ed_st", "uni_church", "all_souls", "university_col", "logic_ln", "queens", "high_st_e", "rose_ln", "magdalen", "st_clems", "mcs", "st_hildas"],
        ["st_clems", "gds_east"],
        ["king_ed_st", "oriel"]
      ],
      green: [
        ["station", "said", "rewley_rd", "hythe_br", "gloucester_green", "george_st", "magd_st", "balliol", "broad_turl", "trinity", "blackwells", "sheldonian", "holywell_mus", "tuck_shop", "new_college", "holywell_st"],
        ["gloucester_green", "newinnhall", "st_peters", "bonn_sq", "queen_st", "westgate", "ebbes", "story_mus", "pembroke", "gds_south"]
      ],
      brown: [
        ["hythe_br", "worcester", "l_clarendon_st", "oup", "walton_st", "jericho_health", "radcliffe_obs", "green_templeton"],
        ["l_clarendon_st", "wellington_sq", "gds_jericho", "somerville"],
        ["worcester", "beaumont_st", "ashmolean", "randolph"]
      ],
      magenta: [
        ["uni_church", "sq_radcliffe", "brasenose", "rad_cam", "bodleian", "bridge_sighs", "hertford", "catte_st", "sheldonian", "kings_arms", "wadham", "parks_rd_s", "university_museum", "parks_rd", "keble", "parks_rd_n", "university_parks", "north_walk_w", "north_walk", "north_walk_e", "thorn_walk", "pavilion", "tennis", "s_parks_rd", "linacre", "manor_rd", "holywell_st", "longwall_n", "longwall_s", "rose_ln"],
        ["university_museum", "rhodes", "mansfield_rd", "s_parks_rd"],
        ["manor_rd", "st_catherines"],
        ["north_walk_e", "norham_gard", "lmh"]
      ],
      yellow: [
        ["st_peters", "oxford_union", "cornmarket", "covered_market", "turl_st", "brasenose_ln", "bodleian", "new_coll_ln", "queens_lane", "st_edmund_hall", "ql", "queens", "exam_sch", "merton_st", "merton", "magpie_ln", "corpus_christi", "bear_ln", "blue_boar", "town_hall"],
        ["corpus_christi", "oriel"]
      ],
      purple: [["broad_turl", "exeter", "turl_st_n", "jesus", "turl_st", "turl_st_s", "lincoln", "high_st"]],
      orange: [["mansfield_rd", "mansfield", "uni_club", "harris_manchester", "new_college"]],
      blue: [
        ["wolfson", "cherwell_boat", "lmh", "duck_pond", "parsons", "st_catherines", "holywell_ford", "deer_park", "magdalen", "punt", "botanical_gardens", "cricket_island", "zigzags", "boathouse_island", "boat_bridge", "chch_meadow", "isis", "head_of_river"],
        ["boathouse_island", "greenbanks", "longbridges"]
      ]
    };

    const STATION_MAP = new Map();
    STATIONS.forEach(s => { s.lines = new Set(); STATION_MAP.set(s.id, s); });

    const ADJACENCY = {};
    Object.keys(LINES).forEach(lineId => {
      ADJACENCY[lineId] = new Map();
      (LINE_ROUTES[lineId] || []).forEach(branch => {
        for (let i = 0; i < branch.length; i++) {
          const u = branch[i];
          const st = STATION_MAP.get(u);
          if (!st) continue;
          st.lines.add(lineId);
          if (!ADJACENCY[lineId].has(u)) ADJACENCY[lineId].set(u, new Set());
          if (i > 0) {
            const v = branch[i - 1];
            ADJACENCY[lineId].get(u).add(v);
            if (!ADJACENCY[lineId].has(v)) ADJACENCY[lineId].set(v, new Set());
            ADJACENCY[lineId].get(v).add(u);
          }
        }
      });
    });

    STATIONS.forEach(s => { if (s.type === "interchange") s.type = "destination"; });
    STATIONS.forEach(s => { if (s.lines.size > 1) s.interchange = true; });
    const SOUVENIR_POOL = STATIONS.filter(s => s.type !== 'square' && s.id !== 'sheldonian');


  const APSP = new Map();
  function precomputeAPSP() {
    STATIONS.forEach(src => {
      const dist = new Map(), pq = [];
      src.lines.forEach(l => { const k = `${src.id}@${l}`; dist.set(k, 0); pq.push({ k, c: 0 }); });
      while (pq.length) {
        pq.sort((a, b) => a.c - b.c);
        const { k, c } = pq.shift();
        if (c > (dist.get(k) ?? Infinity)) continue;
        const [sid, lid] = k.split('@');
        (ADJACENCY[lid]?.get(sid) || new Set()).forEach(nid => {
          const nk = `${nid}@${lid}`;
          if (c + 1 < (dist.get(nk) ?? Infinity)) { dist.set(nk, c + 1); pq.push({ k: nk, c: c + 1 }); }
        });
        const stObj = STATION_MAP.get(sid);
        if (stObj && stObj.lines.size > 1) stObj.lines.forEach(ol => {
          if (ol !== lid) { const nk = `${sid}@${ol}`; if (c + SWITCH_PENALTY < (dist.get(nk) ?? Infinity)) { dist.set(nk, c + SWITCH_PENALTY); pq.push({ k: nk, c: c + SWITCH_PENALTY }); } }
        });
      }
      STATIONS.forEach(dst => {
        let best = Infinity;
        dst.lines.forEach(l => { const v = dist.get(`${dst.id}@${l}`); if (v !== undefined && v < best) best = v; });
        APSP.set(`${src.id}|${dst.id}`, best);
      });
    });
  }
  precomputeAPSP();

  function graphDist(fromId, toId, lineId = null) {
    if (fromId === toId) return 0;
    const base = APSP.get(`${fromId}|${toId}`) ?? 22;
    if (!lineId) return base;
    const dst = STATION_MAP.get(toId);
    return dst && dst.lines.has(lineId) ? Math.max(0.5, base - 0.9) : base;
  }

  const blockerDistanceCache = new Map();
  function blockerAwareDist(fromId, toId, lineId, blockerSet) {
    if (blockerSet == null) throw new TypeError('blockerSet must be supplied explicitly');
    const blockerKey = blockerSet.size ? [...blockerSet].sort().join(',') : '';
    const cacheKey = `${fromId}|${toId}|${lineId || ''}|${blockerKey}`;
    if (blockerDistanceCache.has(cacheKey)) return blockerDistanceCache.get(cacheKey);
    let result;
    if (blockerSet.size === 0) result = graphDist(fromId, toId, lineId);
    else if (fromId === toId) result = blockerSet.has(toId) ? BLOCKER_DETOUR_COST : 0;
    else {
      const src = STATION_MAP.get(fromId);
      if (!src) result = 22;
      else {
        const startLines = lineId ? [lineId] : Array.from(src.lines);
        const dist = new Map(), pq = [];
        // Binary min-heap avoids repeatedly sorting/shifting the whole frontier.
        // This path is used heavily by Hard AI rollouts when blockers are present.
        const push = item => {
          let i = pq.length; pq.push(item);
          while (i > 0) { const parent = (i - 1) >> 1; if (pq[parent].c <= item.c) break; pq[i] = pq[parent]; i = parent; }
          pq[i] = item;
        };
        const pop = () => {
          const first = pq[0], last = pq.pop();
          if (pq.length) {
            let i = 0;
            while (true) {
              const left = i * 2 + 1, right = left + 1;
              if (left >= pq.length) break;
              let child = left;
              if (right < pq.length && pq[right].c < pq[left].c) child = right;
              if (pq[child].c >= last.c) break;
              pq[i] = pq[child]; i = child;
            }
            pq[i] = last;
          }
          return first;
        };
        startLines.forEach(l => { const k = `${fromId}@${l}`; dist.set(k, 0); push({ k, c: 0 }); });
        let found = false;
        while (pq.length) {
          const { k, c } = pop();
          if (c > (dist.get(k) ?? Infinity)) continue;
          const [sid, lid] = k.split('@');
          if (sid === toId) { result = c; found = true; break; }
          (ADJACENCY[lid]?.get(sid) || new Set()).forEach(nid => {
            const stepCost = 1 + (blockerSet.has(nid) ? BLOCKER_DETOUR_COST : 0), nk = `${nid}@${lid}`;
            if (c + stepCost < (dist.get(nk) ?? Infinity)) { dist.set(nk, c + stepCost); push({ k: nk, c: c + stepCost }); }
          });
          const stObj = STATION_MAP.get(sid);
          if (stObj && stObj.lines.size > 1) stObj.lines.forEach(ol => {
            if (ol !== lid) { const nk = `${sid}@${ol}`; if (c + SWITCH_PENALTY < (dist.get(nk) ?? Infinity)) { dist.set(nk, c + SWITCH_PENALTY); push({ k: nk, c: c + SWITCH_PENALTY }); } }
          });
        }
        if (!found) result = graphDist(fromId, toId, lineId) + BLOCKER_DETOUR_COST;
      }
    }
    if (blockerDistanceCache.size > 40000) blockerDistanceCache.clear();
    blockerDistanceCache.set(cacheKey, result);
    return result;
  }

  function computeReachableMoves(stationId, currentLine, maxSteps, canReopenOnSix, blockerSet) {
    if (blockerSet == null) throw new TypeError('blockerSet must be supplied explicitly');
    const st = STATION_MAP.get(stationId);
    if (!st) return [];
    const candidateLines = currentLine ? [currentLine] : Array.from(st.lines);
    const bestByTargetAndLine = new Map();
    candidateLines.forEach(lineId => {
      const adj = ADJACENCY[lineId];
      if (!adj || !adj.has(stationId)) return;
      const stayKey = `${stationId}|${lineId}`;
      bestByTargetAndLine.set(stayKey, { stationId, lineId, steps: 0, path: [stationId], reopenedBlockers: [] });
      const queue = [{ curr: stationId, prev: null, steps: 0, path: [stationId], reopenedBlockers: [] }];
      while (queue.length) {
        const node = queue.shift();
        if (node.steps > 0) {
          const key = `${node.curr}|${lineId}`;
          if (!bestByTargetAndLine.has(key) || node.steps < bestByTargetAndLine.get(key).steps) {
            bestByTargetAndLine.set(key, { stationId: node.curr, lineId, steps: node.steps, path: node.path, reopenedBlockers: node.reopenedBlockers });
          }
        }
        if (node.steps >= maxSteps) continue;
        const nbrs = Array.from(adj.get(node.curr) || []);
        let nextNodes = nbrs.filter(n => n !== node.prev);
        if (!nextNodes.length && node.prev) nextNodes = [node.prev];
        for (const nxt of nextNodes) {
          const blocked = blockerSet.has(nxt);
          if (blocked && !canReopenOnSix) continue;
          const nextReopened = blocked && !node.reopenedBlockers.includes(nxt) ? [...node.reopenedBlockers, nxt] : node.reopenedBlockers;
          queue.push({ curr: nxt, prev: node.curr, steps: node.steps + 1, path: [...node.path, nxt], reopenedBlockers: nextReopened });
        }
      }
    });
    return Array.from(bestByTargetAndLine.values());
  }

  function furthestStationsOnLine(fromId, lineId) {
    const adj = ADJACENCY[lineId];
    if (!adj || !adj.has(fromId)) return { stations: [fromId], distance: 0 };
    const distances = new Map([[fromId, 0]]), queue = [fromId];
    for (let i = 0; i < queue.length; i++) (adj.get(queue[i]) || new Set()).forEach(next => {
      if (!distances.has(next)) { distances.set(next, distances.get(queue[i]) + 1); queue.push(next); }
    });
    const maxDistance = Math.max(0, ...distances.values());
    const stations = [...distances.entries()].filter(([, d]) => d === maxDistance).map(([sid]) => sid)
      .sort((a, b) => STATION_MAP.get(a).name.localeCompare(STATION_MAP.get(b).name));
    return { stations, distance: maxDistance };
  }

  // A player away from an interchange may be unable to reach either next
  // interchange without crossing a blocker. Such a position is six-dependent:
  // ordinary rolls can move within the corridor, but cannot escape it.
  function blockerEntrapmentStatus(stationId, lineId, blockerSet) {
    if (blockerSet == null) throw new TypeError('blockerSet must be supplied explicitly');
    const here = STATION_MAP.get(stationId), adj = ADJACENCY[lineId];
    if (!here || !adj || !adj.has(stationId)) return { status: 'unknown', directions: [] };
    if (here.lines.size > 1) return { status: 'at-interchange', directions: [] };
    const neighbours = [...(adj.get(stationId) || [])];
    // A terminal station has one exit, not zero risk. If its sole neighbouring
    // station is blocked, a player cannot leave on an ordinary roll: a six is
    // required to reopen that blocker. Preserve the distinct clear-endpoint
    // status so callers can still distinguish an ordinary terminal position.
    if (neighbours.length === 1) {
      const exitStationId = neighbours[0], blocked = blockerSet.has(exitStationId);
      return { status: blocked ? 'six-dependent' : 'single-exit',
        directions: [{ status: blocked ? 'blocked' : 'open', exitStationId,
          blocked, nearestInterchangeDistance: null }] };
    }
    if (neighbours.length < 1) return { status: 'no-exit', directions: [] };
    const directions = neighbours.map(first => {
      const queue = [{ id: first, previous: stationId, blocked: blockerSet.has(first), distance: 1 }];
      const seen = new Set(); let found = false, clearPath = false, nearestDistance = Infinity;
      for (let i = 0; i < queue.length; i++) {
        const node = queue[i], key = `${node.id}|${node.blocked}`;
        if (seen.has(key)) continue; seen.add(key);
        const station = STATION_MAP.get(node.id);
        if (station && station.lines.size > 1) {
          found = true; nearestDistance = Math.min(nearestDistance, node.distance);
          if (!node.blocked) clearPath = true;
          continue; // the first interchange is the boundary of this direction
        }
        for (const next of (adj.get(node.id) || [])) {
          if (next === node.previous) continue;
          queue.push({ id: next, previous: node.id, blocked: node.blocked || blockerSet.has(next), distance: node.distance + 1 });
        }
      }
      return { status: !found ? 'no-interchange' : clearPath ? 'open' : 'blocked', nearestInterchangeDistance: Number.isFinite(nearestDistance) ? nearestDistance : null };
    });
    const blockedCount = directions.filter(x => x.status === 'blocked').length;
    const openCount = directions.filter(x => x.status === 'open').length;
    const hasBlocked = blockedCount > 0;
    const status = directions.length >= 2 && hasBlocked && openCount === 0
      ? 'six-dependent'
      : hasBlocked ? 'partially-constrained' : 'free';
    return { status, directions };
  }


  function isLegalBlockerDestination(stationId, blockerSet, occupiedSet, reservedStationId = null) {
    if (blockerSet == null || occupiedSet == null) throw new TypeError('blockerSet and occupiedSet must be supplied explicitly');
    return STATION_MAP.has(stationId) && stationId !== 'sheldonian' && stationId !== reservedStationId &&
      !blockerSet.has(stationId) && !occupiedSet.has(stationId);
  }

  root.OxfordBoardData = Object.freeze({
    LINES, STATIONS, LINE_ROUTES, STATION_MAP, ADJACENCY, SOUVENIR_POOL, APSP,
    SWITCH_PENALTY, BLOCKER_DETOUR_COST,
    graphDist, blockerAwareDist, computeReachableMoves, furthestStationsOnLine, blockerEntrapmentStatus, isLegalBlockerDestination
  });
})(window);
