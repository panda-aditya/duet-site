// Native check: prints what the browser would see. Usage: native TEXT read dies understudy [trace file [phase]]
// native sweep K N: every Nth death from K on, of both messages, as "read understudy clock lost fault"
#include <cstdio>
#include <initializer_list>
#include <cstdlib>
#include <cstring>
#include <cstdint>
extern "C" { int run(const uint8_t*, int, int, int, int); const void* lines(); const void* acks(); int acks_n(); const void* got(); int got_n();
  const void* kept(); int kept_n(); const void* told(); int told_n(); int status(); int finished(); }
extern int phase;
static void show(const char* n, const void* p, int k) { printf(" %s=", n); for (int i = 0; i < k; i++) printf("%02x", ((const uint8_t*)p)[i]); }
static void sweep(int k, int every) {   // lost: bytes of the text that the controller got wrong, or that were refused
  for (int read : {1, 0}) for (int duet : {1, 0}) {
    const char* text = read ? "21.5 C" : "HELLO"; int len = strlen(text), n = run((const uint8_t*)text, len, read, -1, 0);
    for (int d = k; d < n; d += every) {
      run((const uint8_t*)text, len, read, d, duet); int lost = 0; const uint8_t *g = (const uint8_t*)got(), *a = (const uint8_t*)acks(), *t = (const uint8_t*)told();
      if (read) for (int i = 0; i < len; i++) lost += i >= got_n() || g[i] != text[i];
      else for (int i = 0; i < len; i++) lost += i + 2 >= acks_n() || !a[i + 2] || (duet && (i + 2 >= told_n() || t[i + 2] != text[i]));
      printf("%d %d %d %d %d\n", read, duet, d, lost, status() >> 5 & 1);
    }
  }
}
int main(int c, char** v) {
  if (c == 4 && !strcmp(v[1], "sweep")) { sweep(atoi(v[2]), atoi(v[3])); return 0; }
  if (c > 6) phase = atoi(v[6]);
  int n = run((const uint8_t*)v[1], strlen(v[1]), atoi(v[2]), atoi(v[3]), atoi(v[4]));
  printf("cycles=%d done=%d status=%04x", n, finished(), status());
  show("acks", acks(), acks_n()); show("got", got(), got_n()); show("kept", kept(), kept_n()); show("told", told(), told_n()); puts("");
  if (c > 5) { FILE* f = fopen(v[5], "wb"); fwrite(lines(), 1, n, f); fclose(f); }
}
