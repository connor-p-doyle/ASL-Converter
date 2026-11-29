# Education vocabulary images

The Classroom Vocabulary Spotlight's dictionary uses local, reviewed photographs from Wikimedia Commons. Each image shows a credit with its source, author, license, and any resizing. Image credits also apply to copies of the files in `public/education/vocabulary`.

Optional settings go in `.env.local`. Restart Vite after changing them.

- `VITE_EDU_OPENVERSE=true` enables Openverse matching for reviewed concrete nouns outside the local dictionary. In Classroom mode, try typing **acorn** using Lesson options. The browser sends a fixed catalog ID and displays the reviewed local photo only when the response matches its source and license. Lookups are cached for the page session. Other words remain text-only.

Before adding a fallback, review the actual picture for classroom use, verify the author's license on the source page, and add its exact Openverse record and reviewed local image to `vocabularyImages.js`. Never pass a raw transcript or use live search results as image URLs.
