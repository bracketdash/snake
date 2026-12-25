# Snake

Play Snake, with or without a hint for every turn, take it a step at a time, or watch it eat apple after apple until the snake fills the whole board.

1. Go here: https://bracketdash.github.io/snake/
2. Tap **Play** and steer: swipe the board, tap the side you want to go, or use the arrow keys (or W, A, S and D). It goes a little faster with each apple. Space pauses, and so does leaving the page. Your best on each board size is kept, for games without Undo or any help.
3. Tap **Auto** to watch it play. The arrow at the top right makes it go faster. An 8 × 8 board takes about a minute and a half at normal speed, 12 × 12 about seven, and 16 × 16 over twenty. Turn on **Start another once Auto fills it** to keep it going.
4. Turn on **Show the loop** to see the path it has in mind, and where it cuts corners.
5. To take your time, don't press Play: then the snake moves only when you do.
6. The dashed square is the best way to go, and the button with the arrow goes there when the snake is waiting for you. Turn off **Show hints** to play without them, and to set a best.
7. If you box yourself in or run into something, Undo takes you back.

Your game is saved in your browser.

## How it works

It starts from a loop that goes through every square of the board and back to where it began. A snake that only follows the loop can never trap itself, and gets every apple in the end, but it's slow. So it also takes shortcuts: from any square it can jump ahead on the loop, as long as it doesn't pass its own tail. The snake still lies along the loop in order, so following it is still safe. That gets the board filled in about half the steps the loop alone would take.

The loop is new each time. The board is cut into blocks of four, the blocks are joined up at random like a maze with no way round, and the loop runs along the walls of the maze.

Started that way it has filled the board every time, in over 20,000 games. If you've been steering, the snake may not lie along its loop, so it looks for another one that suits. Failing that, it heads wherever leaves a way out to its tail until it's back in line. That works about 98 times in 100. The rest are snakes too tangled to save.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the Auto button, the help window and the light / dark / system switch. Its utils plugin saves the game. Both load from jsDelivr, and the switch for how fast the snake goes comes from [Hatchlings](https://github.com/bracketdash/hatchlings). The rest of the folder is the page, `app.js` (the page's code), `snake.js` (the rules, the loops and the player) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/snake.test.js` checks the rules, that every loop goes through every square, that the snake fills the board every time on all three sizes, and that it nearly always does after someone else has steered. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
