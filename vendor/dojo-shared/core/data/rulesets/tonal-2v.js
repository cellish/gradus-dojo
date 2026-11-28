/* dojo-shared core — data/rulesets/tonal-2v.js
 * tonal-2v.json と同じ中身を、<script>・Worker の importScripts・Node の require で読める形にしたもの
 * (core はネットワークに触れないので、ブラウザでは JSON を fetch しない)。
 * 正本は tonal-2v.json。直すときは両方を同じに直す(core/test/rulesets.test.js が一致を確かめる)。
 * ブラウザ・Worker: rules.js の後に読み込むと DojoCore.loadRuleset で定義する。Node: データをそのまま返す。
 */
(function (root, def) {
  if (typeof module === 'object' && module.exports) module.exports = def;
  else if (root.DojoCore && root.DojoCore.loadRuleset) root.DojoCore.loadRuleset(def);
  else throw new Error('data/rulesets/tonal-2v.js は rules.js の後に読み込む');
})(typeof globalThis !== 'undefined' ? globalThis : this,
  {
   "id": "tonal-2v",
   "style": "tonal",
   "texture": 2,
   "name": {
    "ja": "調性(二声)",
    "en": ""
   },
   "about": "Gradus の調性版(和音の上の二声。gradus-dojo docs/DESIGN.md 4.3、QUEUE D33〜D38)。声部は2つ(上から S ソプラノ・B バス。D33: バスを与えるときは given)。和音と調を使う規則は、判定の入力 View の key・columns[].chord・strong・species が要る(score.js の columns)。段階・点数は D38(厳格版の罰点表 3・2・1点にそろえた)。app: true は GR の厳格版と同じ旋律の規則で、まだ GR の analyze が判定する。期待値は作者の確認待ち(core/tasks/tonal-2v/CHECK.md)",
   "extends": null,
   "params": {
    "minorForm": "melodic"
   },
   "rules": [
    {
     "rule": "parallel",
     "level": "error",
     "points": 3,
     "name": {
      "ja": "平行5度・8度",
      "en": ""
     },
     "params": {
      "pairs": "all",
      "skipCrossed": false,
      "caseFrom": "both"
     },
     "text": {
      "ja": {
       "msg": {
        "fifth": "{upper}と{lower}が連続5度です",
        "octave": "{upper}と{lower}が連続8度です",
        "unison": "{upper}と{lower}が連続1度（同度）です"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "contrary",
     "level": "error",
     "points": 3,
     "name": {
      "ja": "反行による連続5度・8度",
      "en": ""
     },
     "params": {
      "pairs": "all",
      "skipCrossed": false,
      "caseFrom": "both"
     },
     "text": {
      "ja": {
       "msg": {
        "fifth": "{upper}と{lower}が反行で連続5度です",
        "octave": "{upper}と{lower}が反行で連続8度です",
        "unison": "{upper}と{lower}が反行で連続1度（同度）です"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "hidden",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "隠伏5度・8度(ソプラノが跳躍)",
      "en": ""
     },
     "params": {
      "pairs": "outer",
      "skipCrossed": false,
      "prev": "notSameKind",
      "minUpperMove": 3,
      "refs": "arrival"
     },
     "text": {
      "ja": {
       "msg": {
        "fifth": "隠伏5度です(ソプラノが跳躍して完全5度へ入ります)",
        "octave": "隠伏8度です(ソプラノが跳躍して8度へ入ります)",
        "unison": "隠伏8度です(ソプラノが跳躍して同度へ入ります)"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "crossing",
     "level": "error",
     "points": 1,
     "name": {
      "ja": "声部の交差",
      "en": ""
     },
     "params": {
      "pairs": "adjacent",
      "compare": "step"
     },
     "text": {
      "ja": {
       "msg": "{upper}が{lower}より低くなっています"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "overlap",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "声部の超越",
      "en": ""
     },
     "params": {
      "pairs": "adjacent",
      "compare": "midi"
     },
     "text": {
      "ja": {
       "msg": {
        "up": "{lower}が前の{upper}の音より上へ超えています",
        "down": "{upper}が前の{lower}の音より下へ超えています"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "leap",
     "level": "error",
     "points": 1,
     "name": {
      "ja": "7度・オクターヴを超える跳躍",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ],
      "measure": "steps"
     },
     "text": {
      "ja": {
       "msg": {
        "over": "{voice}がオクターヴを超えて跳躍しています",
        "seventh": "{voice}が7度跳躍しています"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "augMel",
     "level": "error",
     "points": 1,
     "name": {
      "ja": "増音程と、解決しない減5度の旋律進行",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": {
        "aug": "{voice}が{iv}で進んでいます",
        "dim": "{voice}が{iv}で進み、次に反対方向へ2度進んでいません",
        "dimLast": "{voice}が{iv}で最後の和音へ進んでいます（減5度の後は反対方向へ2度進んで解決します）"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "range",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "声部の音域",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ],
      "ranges": {
       "S": [
        60,
        79
       ],
       "B": [
        40,
        62
       ]
      }
     },
     "text": {
      "ja": {
       "msg": "{voice}の {note} は音域外です"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "spacing",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "声部間の間隔が3オクターヴを超える",
      "en": ""
     },
     "params": {
      "pairs": "adjacent",
      "maxSteps": 21
     },
     "text": {
      "ja": {
       "msg": "{upper}と{lower}の間が3オクターヴを超えています"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "unison",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "途中の同度",
      "en": ""
     },
     "params": {
      "pairs": "all"
     },
     "text": {
      "ja": {
       "msg": "{upper}と{lower}が途中で同度になっています"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "chordTone",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "拍頭の音が和音の構成音でない",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": "{voice}の {note} は拍頭で、和音 {chord} の構成音ではありません"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "nct",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "非和声音の形",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": {
        "form": "{voice}の {note} は和音 {chord} の構成音でなく、この類で使える非和声音(経過音・刺繍音など)の形になっていません",
        "none": "{voice}の {note} は和音 {chord} の構成音ではありません(この類では、拍頭以外も構成音にします)"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "susp",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "掛留の解決",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": {
        "resolve": "{voice}の掛留 {note} が、2度下行で和音の構成音へ解決していません",
        "none": "{voice}の掛留 {note} が解決しないまま終わっています"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "prep",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "掛留の準備",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": "{voice}の掛留 {note} が、前の和音の構成音で準備されていません"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "bassNote",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "バスが和音のバス音でない",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": "{voice}の {note} は、和音 {chord} のバス音 {want} ではありません"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "sixFour",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "第2転回形",
      "en": ""
     },
     "params": {
      "roles": [
       "answer",
       "given"
      ]
     },
     "text": {
      "ja": {
       "msg": "和音 {chord} が第2転回形です(バスに第5音 {note})"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "third",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "第3音が無い",
      "en": ""
     },
     "text": {
      "ja": {
       "msg": "和音 {chord} の第3音 {third} がありません(空虚5度・8度)"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "ltDouble",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "導音の重複",
      "en": ""
     },
     "params": {
      "roles": [
       "answer",
       "given"
      ],
      "requireComplete": true
     },
     "text": {
      "ja": {
       "msg": "導音 {note} が重複しています"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "ltOuter",
     "level": "error",
     "points": 1,
     "name": {
      "ja": "導音が主音へ進まない",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": "{voice}の導音 {note} が主音へ進んでいません"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "seventh",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "第7音が2度下行しない",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": "{voice}の第7音 {note} が2度下行していません"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "first",
     "level": "error",
     "points": 1,
     "name": {
      "ja": "始まりの音",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": "{voice}の最初の音 {note} は主和音の構成音ではありません"
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "last",
     "level": "error",
     "points": 1,
     "name": {
      "ja": "終わりの形",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": {
        "bass": "{voice}が属音から主音へ(5→1)終わっていません",
        "top": "{voice}が主音へ、2度下行(2→1)か導音から(7→1)終わっていません",
        "interval": "最後の2声が8度(同度)になっていません"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "outOfKey",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "調の外の音",
      "en": ""
     },
     "params": {
      "roles": [
       "answer"
      ]
     },
     "text": {
      "ja": {
       "msg": {
        "scale": "{voice}の {note} は{key}の音階にありません",
        "clash": "{voice}の {note}(旋律的短音階で上げた音)が、和音 {chord} の {other} と半音でぶつかります"
       }
      },
      "en": {
       "msg": "",
       "why": ""
      }
     }
    },
    {
     "rule": "repeat",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "同音反復",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "sixth",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "6度の跳躍",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "comp",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "跳躍後の埋め合わせ",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "twoLeaps",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "同方向の連続跳躍",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "climax",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "最高音の重複",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "run",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "3度・6度の連続",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "beatpar",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "拍頭間の平行",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "syncBreak",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "シンコペーションの中断",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "rhythm",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "リズムの変化",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "eighthStep",
     "level": "error",
     "points": 2,
     "name": {
      "ja": "8分音符の順次進行",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "eighthPlace",
     "level": "error",
     "points": 1,
     "name": {
      "ja": "8分音符の位置",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "eighthUp",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "8分音符の上行",
      "en": ""
     },
     "app": true
    },
    {
     "rule": "eighthMany",
     "level": "warn",
     "points": 1,
     "name": {
      "ja": "8分音符が多すぎる",
      "en": ""
     },
     "app": true
    }
   ]
  }
);
