# Matando os Carapanã

Minigame made during the PupunhaLab event about killing carapanãs with a raquete elétrica because you forgot the window open during nightfall!

[Play it on itch.io](https://lumamontes.itch.io/matando-os-carapana) · [Other games from the jam](https://itch.io/jam/pupunhalab-criando-minijogos-do-meio-do-mundo/entries)

![Matando os Carapanã gameplay](docs/gameplay.gif)

[Gameplay video (mp4)](docs/gameplay.mp4)

## About

The idea came up after a collective brainstorm and writing-on-paper session among the participants. I eventually made this one because I thought it could be done very simply in the limited time!

It's heavily inspired by Fruit Ninja mechanic-wise, and some of the assets were drawn by me!

## How it was made

I spent most of the time drawing, editing the assets, writing down the rules, etc. After writing down all the assets, states, rules, boundaries and necessary validations in a SPEC, I used Google's Antigravity to one-shot the game. It used HTML + CSS + JavaScript and was mostly fine in just one round, since the validations I wrote guaranteed the output matched my quality requirements. I did another round after the one-shot to make a few small polishes, but other than that, that was it. It was a very fun and quick project!

## Screenshots

| | |
| --- | --- |
| ![Playing with the electric racket](docs/screenshots/jogando.jpg) | ![Start screen](docs/screenshots/menu.jpg) |
| ![18:18 intro scene](docs/screenshots/cutscene.jpg) | ![End of round score](docs/screenshots/fim.jpg) |

<img src="docs/screenshots/celular-menu.jpg" alt="Start screen on mobile" width="220" /> <img src="docs/screenshots/celular-jogando.jpg" alt="Playing on mobile" width="220" />

## Running locally

No build step. From the project folder:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. To try it on your phone, use your computer's IP on the same Wi-Fi network.

## Files

```
index.html        screens and canvas
style.css         paper collage look
js/game.js        game flow
js/waves.js       mosquito waves
js/entities.js    mosquitoes, racket and sparks
js/room.js        the room and nightfall
js/audio.js       sounds
js/assets.js      image and sound list
assets/           drawings and sounds
docs/             video, gif and screenshots
```

## Publishing on itch.io

```bash
zip -r matando-os-carapana-itch.zip index.html style.css js assets
```

Upload the zip as an HTML project, check "This file will be played in the browser" and "Mobile friendly", and add the `pupunhalab` tag.
