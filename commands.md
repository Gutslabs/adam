backend

bun run start

frontend

PORT=3001 bun run dev:web

ngrok
export NGROK_AUTHTOKEN="$(awk -F= '/^NGROK_AUTHTOKEN=/{print $2}' .env.local)"
./node_modules/.bin/ngrok config add-authtoken "$NGROK_AUTHTOKEN"
./node_modules/.bin/ngrok http 3000 --log=stdout
