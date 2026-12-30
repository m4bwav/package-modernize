# Sourced by the npm scripts here: `npm view` that tells "not on the registry" from "the registry did not answer".
# npm_read ARGS...  runs `npm view ARGS --json`. 0: OUT has the JSON (empty when npm has nothing to say). 1: npm said
# E404. 2: no answer, a refused login or anything else, so nothing is known. For 1 and 2, WHY has the code and the first
# line of the message; npm writes them as JSON on stdout, which a plain `npm view ... --json` takes for data.
npm_read() {
  WHY=""
  OUT="$(npm view "$@" --json 2>/dev/null </dev/null)" && return 0
  WHY="$(printf '%s' "$OUT" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let e={};try{e=JSON.parse(s).error||{}}catch{}
    console.log([e.code||"no error code",(e.summary||"").split("\n")[0].slice(0,200)].filter(Boolean).join(": "))})')"
  OUT=""
  case "$WHY" in E404*) return 1 ;; *) return 2 ;; esac
}
