// guessanumber3.js
// Run with:  node guessanumber3.js
// Uses only built-in Node modules, so no "npm install" is needed.

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const MAX_GUESSES = 5;

// All active games, keyed by the game number the web page sends us.
// Each value looks like: { secret: 42, used: 0, over: false }
const games = new Map();

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req, callback) {
  let data = "";
  req.on("data", (chunk) => {
    data += chunk;
    if (data.length > 10000) req.destroy(); // ignore absurdly large requests
  });
  req.on("end", () => {
    try {
      callback(null, data ? JSON.parse(data) : {});
    } catch (err) {
      callback(err);
    }
  });
}

function isWholeNumber(value) {
  return typeof value === "number" && Number.isInteger(value);
}

// ---- Route handlers -------------------------------------------------------

function handleStart(body, res) {
  if (!isWholeNumber(body.gameNumber)) {
    return sendJson(res, 400, { error: "A valid game number is required." });
  }
  const secret = Math.floor(Math.random() * 100) + 1; // 1 to 100
  games.set(body.gameNumber, { secret: secret, used: 0, over: false });

  console.log("------------------------------------------------");
  console.log(`Game number ${body.gameNumber} received from the client.`);
  console.log(`Game ${body.gameNumber}: the number to guess is ${secret}`);
  sendJson(res, 200, { gameNumber: body.gameNumber, maxGuesses: MAX_GUESSES });
}

function handleGuess(body, res) {
  const game = games.get(body.gameNumber);
  if (!game) {
    return sendJson(res, 404, {
      error: "Game not found. Press Start Game to begin a new game.",
    });
  }
  if (game.over) {
    return sendJson(res, 400, {
      error: "This game is over. Press Start Game to play again.",
    });
  }

  const guess = body.guess;
  if (!isWholeNumber(guess) || guess < 1 || guess > 100) {
    // Invalid guesses are NOT counted.
    console.log(`Game ${body.gameNumber}: invalid guess rejected (${body.guess})`);
    return sendJson(res, 400, {
      error: "Please enter a whole number between 1 and 100.",
    });
  }

  game.used++;
  const guessesLeft = MAX_GUESSES - game.used;
  const reply = { guessNumber: game.used, guessesLeft: guessesLeft };

  if (guess === game.secret) {
    game.over = true;
    reply.result = "correct";
    reply.answer = game.secret;
    console.log(`Game ${body.gameNumber}: guess ${game.used} = ${guess} -> CORRECT (player won)`);
  } else if (game.used >= MAX_GUESSES) {
    game.over = true;
    reply.result = guess < game.secret ? "low" : "high";
    reply.lost = true;
    reply.answer = game.secret;
    console.log(`Game ${body.gameNumber}: guess ${game.used} = ${guess} -> wrong. Out of guesses (player lost). Answer was ${game.secret}`);
  } else {
    reply.result = guess < game.secret ? "low" : "high";
    console.log(`Game ${body.gameNumber}: guess ${game.used} = ${guess} -> too ${reply.result}`);
  }
  sendJson(res, 200, reply);
}

function handleReset(body, res) {
  games.delete(body.gameNumber);
  console.log(`Game ${body.gameNumber}: reset by the player.`);
  sendJson(res, 200, { reset: true });
}

// ---- Server ---------------------------------------------------------------

const server = http.createServer((req, res) => {
  // Browsers send an OPTIONS "preflight" request before a cross-origin POST.
  if (req.method === "OPTIONS") {
    return sendJson(res, 204, {});
  }

  // Convenience: also serve the HTML page, so you can test locally at
  // http://localhost:3000 with only this one command.
  if (req.method === "GET" && (req.url === "/" || req.url === "/guessanumber3.html")) {
    const file = path.join(__dirname, "guessanumber3.html");
    return fs.readFile(file, (err, html) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        return res.end("guessanumber3.html not found next to guessanumber3.js");
      }
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(html);
    });
  }

  const routes = { "/start": handleStart, "/guess": handleGuess, "/reset": handleReset };
  const handler = routes[req.url];

  if (req.method === "POST" && handler) {
    return readJsonBody(req, (err, body) => {
      if (err) return sendJson(res, 400, { error: "Request was not valid JSON." });
      handler(body, res);
    });
  }

  sendJson(res, 404, { error: "Not found." });
});

server.listen(PORT, () => {
  console.log(`Guess a Number server is running on port ${PORT}`);
  console.log("Waiting for a game to start...");
});
