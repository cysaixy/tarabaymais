# Firebase Auth emulator for the local Docker demo: phone sign-in without a
# real Firebase project or SMS. The one-time code appears in this container's
# log (docker compose logs firebase) and at
# http://localhost:9099/emulator/v1/projects/demo-tarabaymais/verificationCodes
# Never used by a real deployment: the backend refuses the emulator unless
# NODE_ENV=development, and only a "demo" frontend build connects to it.
FROM node:24.24-slim

# The Auth emulator is part of firebase-tools and needs no Java.
RUN npm install --global firebase-tools@16.0.1 && npm cache clean --force

WORKDIR /emulator
COPY firebase.json ./

ENV NO_UPDATE_NOTIFIER=1
EXPOSE 9099
# A "demo-" project id never touches a real Firebase project.
CMD ["firebase", "emulators:start", "--only", "auth", "--project", "demo-tarabaymais"]
