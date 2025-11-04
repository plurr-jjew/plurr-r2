import { WorkerEntrypoint } from "cloudflare:workers";

export default class extends WorkerEntrypoint<Env> {
  async fetch(request: Request) {
    const url = new URL(request.url);
    const key = url.pathname.slice(1);

    switch (request.method) {
      case "PUT": {
        await this.env.IMAGES_BUCKET.put(key, request.body, {
          onlyIf: request.headers,
          httpMetadata: request.headers,
        });
        return new Response(`Put ${key} successfully!`);
      }
      case "GET": {
        const object = await this.env.IMAGES_BUCKET.get(key, {
          onlyIf: request.headers,
          range: request.headers,
        });

        if (object === null) {
          return new Response("Object Not Found", { status: 404 });
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("etag", object.httpEtag);

        // When no body is present, preconditions have failed
        return new Response("body" in object ? object.body : undefined, {
          status: "body" in object ? 200 : 412,
          headers,
        });
      }
      case "DELETE": {
        /**
         * DELETE /lobby/lobby-id/{lobby-id}
         * Delete all images in the folder lobby-id
         */
        if (key.match(/^lobby\/lobby-id\/[^\/]+$/)) {
          const lobbyId = key.replace('lobby/lobby-id/', '');
          const listed = await this.env.IMAGES_BUCKET.list({ prefix: `${lobbyId}` });
          await Promise.all(listed.objects.map(
            (object: { key: string }) => this.env.IMAGES_BUCKET.delete(object.key)
          ));
          return new Response("Deleted lobby images");
        } else {
          await this.env.IMAGES_BUCKET.delete(key);
          return new Response("Deleted!");
        }
      }
      default:
        return new Response("Method Not Allowed", {
          status: 405,
          headers: {
            Allow: "PUT, GET, DELETE",
          },
        });
    }
  }
};