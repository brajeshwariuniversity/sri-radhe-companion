# Adding more books

Every book is one file in the folder `src/books/`, for example `src/books/bhagavad-gita.json`.
The app picks up every file there on its next build. Nothing else needs to change.

## Easiest way
Send the book's PDF to Claude in the chat. Claude makes the file (boxes for narration, dialogues,
verses and notes, names of the speakers, Hindi translation, Devanagari verses), chapter by chapter.
Then upload the file into `src/books/` on GitHub and commit. The new build has the book.

## Using a book
- 📖 Choose from book → tap the book's name (📚 chips at the top) → chapter → tap any part to hear it.
- Or just ask: "Rādhe, read me the Bhagavad-gītā, chapter 2", "continue the book".
- Every person in the book speaks in their own voice; you can stop, ask questions, and talk with them.

## The file format (for reference)
```json
{
  "title": "Śrī Bhagavad-gītā",
  "title_hi": "श्रीमद्भगवद्गीता",
  "narrator": "narrator",
  "cast": {
    "arjuna":  { "en": "Arjuna",  "hi": "अर्जुन",  "g": "m" },
    "sanjaya": { "en": "Sañjaya", "hi": "सञ्जय", "g": "m" }
  },
  "chapters": [
    { "ch": 1, "title": "Observing the armies", "title_hi": "सेना-निरीक्षण",
      "lines": [
        { "who": "narrator", "k": "nar",   "t": "English text", "h": "हिन्दी पाठ" },
        { "who": "arjuna",   "k": "dlg",   "t": "English words of Arjuna", "h": "अर्जुन के शब्द" },
        { "who": "krsna",    "k": "verse", "t": "roman sanskrit", "d": "देवनागरी श्लोक", "h": "देवनागरी श्लोक", "v": "2.20" },
        { "who": "note",     "k": "note",  "t": "A footnote", "h": "टिप्पणी" }
      ] }
  ]
}
```
- `k`: `nar` narration, `dlg` someone speaking, `verse` a verse (shown in Devanagari), `note` a footnote (shown, not read aloud).
- `who`: a name from `cast` (or one the app already knows, like `krsna`, `radhe`, `lalita`). Its voice can be chosen in ⚙ → Voices.
- `narrator`: who reads the narration. `g`: `m` or `f`, for the default voice.

## Books with an index of names
A book may have `"index": [{"name", "ref", "desc"}]`. Śrī Rādhe and every character use it through the `look_up` tool when you ask about family, sakhīs, mañjarīs, friends, servants, cows, pets, places or ornaments, and answer only from what it returns.
`ganoddesa-dipika.json` (Śrī Rādhā-Kṛṣṇa-gaṇoddeśa-dīpikā) has 834 names. English and Hindi are complete.
