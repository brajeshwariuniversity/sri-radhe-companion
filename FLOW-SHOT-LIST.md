# Google Flow shot list — moving scenes for the Śrī Rādhe app

Google Flow (labs.google/flow) gives 50 free credits every day. One 8-second clip costs about 8 credits at 360p or 24 credits at 720p, so you can make 2 clips a day at 720p or about 6 at 360p. Credits do not carry over, so make a few clips every day.

The app plays each clip silently and on a loop, under the character voices, during that chapter. Clips you have not made yet show the picture view instead. The words are always the book's own text; the clips are only pictures that move.

## How to make one clip
1. Go to labs.google/flow → sign in → **New project**.
2. Choose **Frames to Video**. As the *first frame*, upload the picture named below. The pictures are in the zip, in the `public/img` folder.
   If you would rather use characters, choose **Ingredients to Video** and add the pictures as ingredients.
3. Paste the prompt. Choose **8 seconds**, landscape (16:9), and 720p (or 360p to save credits).
4. Generate. If you like the result, click **Download** to get the MP4.
5. Rename the file **exactly** as shown, for example `ch10_1.mp4`.
6. GitHub → your `sri-radhe-companion` repository → open `public` → `video` → **Add file → Upload files** → drop the MP4 → **Commit**. The app rebuilds itself in about 8 minutes (each file must be under 25 MB).

Make these four first. They are Śrī Rādhe speaking to you from Goloka, and they play whenever she talks.

**Add this to the end of every prompt:**
> Devotional painting style exactly like the reference image(s), Goloka Vṛndāvana, warm golden light, gentle natural motion (breeze in flowers, hair and garments, petals drifting, birds), slow cinematic camera, no text, no captions, no music. Keep faces, skin colour, ornaments and costumes exactly as in the reference.

## Śrī Rādhe speaking to you
### `radhe_1.mp4`
- First frame: `radhe.jpg`
- Prompt: Śrī Rādhā seated in a flowering kuñja, looking lovingly straight into the camera and speaking softly to the viewer with a playful smile and a teasing glance. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### `radhe_2.mp4`
- First frame: `radhe2.jpg`
- Prompt: Śrī Rādhā beside Rādhā-kuṇḍa lake at sunrise, raising her hand in a loving gesture of invitation, speaking tenderly to the viewer, inviting her to come home. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### `radhe_3.mp4`
- First frame: `c_radhe3.jpg`
- Prompt: Śrī Rādhā resting her chin on her hand, laughing gently and speaking to the viewer as to a dear friend, swaying slightly. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### `radhe_4.mp4`
- First frame: `radhe.jpg`
- Prompt: Śrī Rādhā in the evening with small lamps glowing around her, speaking with care and affection to the viewer, nodding gently. The person in focus speaks softly with gentle natural lip movement and loving expressions.

## Pastime scenes by chapter (Govinda-līlāmṛta)

## Niśānta (3:36–6:00)

### Chapter 1
- `ch1_1.mp4` — first frame `sc_couple.jpg` — Before dawn in a flower cottage (kuñja): Vṛndā-devī sends parrots and peacocks to wake the Divine Couple; parrots fly to the cottage, stars fading, first light.
- `ch1_2.mp4` — first frame `sc_couple.jpg` — Rādhā and Kṛṣṇa waking in the flower kuñja at dawn; Kṛṣṇa speaks softly to Rādhā; sakhīs peek in smiling. The person in focus speaks softly with gentle natural lip movement and loving expressions.

## Prātaḥ (6:00–8:24)

### Chapter 2
- `ch2_1.mp4` — first frame `radhe2.jpg` — Early morning at Rādhā's home in Yāvaṭa: the sakhīs headed by Lalitā arrive hurriedly to see Rādhā.
- `ch2_2.mp4` — first frame `sc_sakhis2.jpg` — Rādhā being bathed and dressed by her sakhīs and maidservants with flowers and ornaments. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 3
- `ch3_1.mp4` — first frame `sc_sakhis2.jpg` — Mother Yaśodā's kitchen in Nanda-grāma in the morning: Rādhā cooking for Kṛṣṇa with her sakhīs, clay pots, fire, steam.
- `ch3_2.mp4` — first frame `sc_sakhis2.jpg` — Lalitā smiles and whispers to another sakhī while Rādhā cooks with a hidden smile. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 4
- `ch4_1.mp4` — first frame `c_krsna.jpg` — Kṛṣṇa returning from the cow meadows; Mother Yaśodā waiting eagerly at the town gate embraces him.
- `ch4_2.mp4` — first frame `c_krsna.jpg` — Kṛṣṇa eating breakfast before his mother, secretly glancing towards Rādhā. The person in focus speaks softly with gentle natural lip movement and loving expressions.

## Pūrvāhna (8:24–10:48)

### Chapter 5
- `ch5_1.mp4` — first frame `sc_friends.jpg` — Forenoon: Kṛṣṇa leaves for the forest with his friends and cows, playing his flute; the people of Vraja watch him go.
- `ch5_2.mp4` — first frame `sc_sakhis.jpg` — The gopīs looking after Kṛṣṇa as he goes to the forest, longing. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 6
- `ch6_1.mp4` — first frame `sc_friends.jpg` — Kṛṣṇa plays in the forest with his cowherd friends among the cows; laughter, flute, deer nearby.
- `ch6_2.mp4` — first frame `c_krsna.jpg` — Vṛndā-devī places two golden campaka flowers in Kṛṣṇa's hand; he looks at them remembering Rādhā. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 7
- `ch7_1.mp4` — first frame `sc_sun.jpg` — Rādhā-kuṇḍa: a lake with jewelled steps and flower kuñjas all around, lotuses, swans and peacocks; the camera glides over the water.
- `ch7_2.mp4` — first frame `sc_couple.jpg` — Kṛṣṇa arrives at Rādhā-kuṇḍa eager to see his beloved; flower kuñjas around.

## Madhyāhna (10:48–3:36)

### Chapter 8
- `ch8_1.mp4` — first frame `sc_sakhis.jpg` — Midday: Rādhā arrives at Rādhā-kuṇḍa with her sakhīs to meet Kṛṣṇa.
- `ch8_2.mp4` — first frame `sc_sakhis_couple.jpg` — Rādhā in playful loving anger with frowning brows; Kṛṣṇa pleads; the sakhīs smile. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 9
- `ch9_1.mp4` — first frame `sc_couple.jpg` — Rādhā and Kṛṣṇa picking flowers together in the forest, playful glances.
- `ch9_2.mp4` — first frame `sc_sakhis.jpg` — The sakhīs laughing and joking as the Divine Couple walks on. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 10
- `ch10_1.mp4` — first frame `sc_sakhis_couple.jpg` — Kṛṣṇa's flute slips from his hand; Rādhā quickly hides it in her veil; the sakhīs hold back laughter.
- `ch10_2.mp4` — first frame `sc_sakhis_couple.jpg` — Kṛṣṇa searching for his flute among the laughing sakhīs, who point at one another. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 11
- `ch11_1.mp4` — first frame `sc_sakhis2.jpg` — The sakhīs describe Rādhā's beauty in poetry; Rādhā lowers her eyes shyly.
- `ch11_2.mp4` — first frame `sc_sakhis_couple.jpg` — Kṛṣṇa listens delighted, smiling, as the sakhīs praise Rādhā. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 12
- `ch12_1.mp4` — first frame `sc_couple.jpg` — Vṛndā shows the Divine Couple the forest of the six seasons: spring blossoms, summer fruits, monsoon clouds with dancing peacocks.
- `ch12_2.mp4` — first frame `c_krsna.jpg` — Kṛṣṇa plays his flute; birds and deer stand still, enchanted.

### Chapter 13
- `ch13_1.mp4` — first frame `sc_sakhis.jpg` — Autumn forest with swans; a pair of parrots (śuka and śārī) on a branch chatter before Rādhā and Kṛṣṇa.
- `ch13_2.mp4` — first frame `sc_sakhis_couple.jpg` — Rādhā and Kṛṣṇa joking with the sakhīs in a winter forest. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 14
- `ch14_1.mp4` — first frame `sc_sakhis_couple.jpg` — Holi: Rādhā, Kṛṣṇa and the sakhīs spray coloured fragrant water from golden syringes; clouds of coloured powder.
- `ch14_2.mp4` — first frame `sc_couple.jpg` — Swing festival: Rādhā and Kṛṣṇa on a lotus-shaped jewelled swing, pushed by the sakhīs.

### Chapter 15
- `ch15_1.mp4` — first frame `sc_sakhis.jpg` — Water play in Rādhā-kuṇḍa among lotuses, splashing and laughter.
- `ch15_2.mp4` — first frame `sc_picnic.jpg` — The forest picnic: Rādhā lovingly feeds Kṛṣṇa sweets and fruits. The person in focus speaks softly with gentle natural lip movement and loving expressions.

### Chapter 16
- `ch16_1.mp4` — first frame `sc_sakhis.jpg` — Vṛndā holds two parrots on her hand; they sing praises of Kṛṣṇa before the Divine Couple and the sakhīs.
- `ch16_2.mp4` — first frame `sc_sakhis_couple.jpg` — Rādhā and Kṛṣṇa listening happily to the parrots' songs.

### Chapter 17
- `ch17_1.mp4` — first frame `sc_sakhis.jpg` — The parrots sing prayers; the sakhīs listen in bliss, swaying.
- `ch17_2.mp4` — first frame `sc_couple.jpg` — Rādhā and Kṛṣṇa exchange loving glances while the parrots sing.

### Chapter 18
- `ch18_1.mp4` — first frame `sc_sakhis_couple.jpg` — Rādhā and Kṛṣṇa playing dice on a cloth, the sakhīs and Madhumaṅgala watching and arguing playfully.
- `ch18_2.mp4` — first frame `sc_sun.jpg` — Rādhā with her sakhīs worshipping the sun god beside the lake at the sun temple, hands folded. The person in focus speaks softly with gentle natural lip movement and loving expressions.

## Aparāhna (3:36–6:00)

### Chapter 19
- `ch19_1.mp4` — first frame `sc_friends.jpg` — Sunset: Kṛṣṇa returns to Vraja behind his cows, dust rising from their hooves, playing his flute.
- `ch19_2.mp4` — first frame `sc_sakhis2.jpg` — Rādhā on a high tower with her sakhīs watching the road for Kṛṣṇa's arrival.

## Sāyaṃ (6:00–8:24)

### Chapter 20
- `ch20_1.mp4` — first frame `c_krsna.jpg` — Dusk in the cow barn: Kṛṣṇa milks the cows, calves drinking; Nanda Mahārāja watches.
- `ch20_2.mp4` — first frame `sc_sakhis2.jpg` — Evening: Rādhā and her sakhīs at home with lamps, receiving Kṛṣṇa's food remnants.

## Pradoṣa (8:24–10:48)

### Chapter 21
- `ch21_1.mp4` — first frame `radhe2.jpg` — Moonlit night: Rādhā in a white sari with her sakhīs quietly going through the forest to meet Kṛṣṇa.
- `ch21_2.mp4` — first frame `sc_couple.jpg` — The jewelled temple under the desire tree at the Yoga-pīṭha; Vṛndā decorates the kuñjas; the Couple meets.

## Rātri (10:48–3:36)

### Chapter 22
- `ch22_1.mp4` — first frame `c_krsna.jpg` — Moonlit forest by the Yamunā: Kṛṣṇa calls the gopīs with his flute; the gopīs sing in reply.
- `ch22_2.mp4` — first frame `sc_sakhis_couple.jpg` — Circle dance on the moonlit Yamunā bank with Rādhā and Kṛṣṇa in the centre.

### Chapter 23
- `ch23_1.mp4` — first frame `sc_sakhis_couple.jpg` — The Rāsa dance: Kṛṣṇa dancing with Rādhā in the centre, the gopīs circling, moonlight, jewels sparkling.
- `ch23_2.mp4` — first frame `sc_couple.jpg` — After the dance: Rādhā and Kṛṣṇa resting in a flower kuñja while sakhīs fan them gently.

You can add a third clip, `ch<N>_3.mp4`, for any chapter. The app takes them in turn.

## Making new scene pictures with ChatGPT (or Flow's own image tool)

For any shot above, you can first make a **new picture** of that scene, then animate it in Flow with Frames to Video.

1. Open ChatGPT (or Flow → Image) and attach your character pictures as references: `radhe.jpg`, `c_krsna.jpg`, `s_lalita.jpg`, `s_visakha.jpg`, `c_sakha.jpg`, `sc_sakhis_couple.jpg` (all in `public/img`).
2. Write:
   > Create a 16:9 landscape devotional painting in exactly the same style, faces, skin colour, ornaments and costumes as the attached pictures. Scene: **[paste the scene text from the shot list]**. Goloka Vṛndāvana, warm golden light, flowers, no text.
3. Save the picture as **`ch<N>_1.jpg`** or **`ch<N>_2.jpg`**, matching the shot (for example `ch3_1.jpg` for Yaśodā's kitchen). Upload it to `public/img` in GitHub.
   - The app shows it at once for that chapter, even before you make the video.
4. Animate it in Flow: **Frames to Video**, first frame = that picture, the same prompt. Name the video `ch<N>_1.mp4` and upload it to `public/video`.

Pictures only show the scene; every word spoken in the app is still the book's own text.

Tip: for chapters without a matching picture (Yaśodā's kitchen, the cow barn, Holi), first use Flow's **image** tool with your pictures as ingredients to make a still, then animate that still with Frames to Video.