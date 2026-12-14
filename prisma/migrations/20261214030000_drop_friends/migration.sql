-- Friends, requests, and friend challenges are removed. Profiles that were visible to friends become private.
UPDATE "User" SET "profileVisibility" = 'private' WHERE "profileVisibility" = 'friends';

ALTER TABLE "User" DROP COLUMN "friendRequests";

DROP TABLE "FriendChallenge";
DROP TABLE "Friendship";
