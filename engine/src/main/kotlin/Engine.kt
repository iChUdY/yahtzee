@file:OptIn(ExperimentalJsExport::class)
import cz.milionar.game.yahtzee.logic.*
import org.json.*

private fun options(match:Match)=JSONArray(match.options.map{ it.takeIf { it>=0 } })
@JsExport
class Game(players:Int, seed:String) {
    private var match = Match.newGame(players, seed.toLong())
    private var stats = MatchStats.empty(players)
    fun move(seat:Int, rev:Int, op:String, at:Int):Boolean {
        val before = match
        val after = when(op) {
            "roll" -> before.roll(seat,rev)
            "mask" -> before.hold(seat,rev,at)
            "hold" -> if(at in 0..4) before.hold(seat,rev,before.held xor (1 shl at)) else null
            "score" -> before.score(seat,rev,at)
            else -> null
        } ?: return false
        stats=when(op){"roll"->stats.rolled(before,after);"score"->stats.scored(before,after);else->stats}
        match=after
        return true
    }
    fun save():String = JSONObject().put("m",match.toJson()).put("stats",stats.toJson()).toString()
    fun load(value:String) {
        val payload=read(JSON.parse<dynamic>(value)) as JSONObject
        match=Match.fromJson(payload.getJSONObject("m"))
        stats=MatchStats.fromJson(payload.getJSONArray("stats"),match.cards.size)
    }
    fun bot():String {
        val d=Bot.decide(match)
        return JSONObject().put("row",d.row).put("mask",d.holdMask).toString()
    }
    fun state():String {
        val m=match
        val cards=m.cards.map { c -> JSONObject().put("scores",JSONArray(c.rows.map{it.takeIf{it>=0}}))
            .put("upper",c.upper).put("lower",c.lower).put("bonus",c.upperBonus).put("joker",c.yahtzeeBonus)
            .put("total",c.total) }
        val s=JSONObject().put("rev",m.revision).put("active",m.active).put("round",m.round)
            .put("rolls",m.rolls).put("dice",JSONArray(m.dice)).put("mask",m.held).put("canRoll",m.canRoll)
            .put("canHold",m.canHold).put("points",options(m)).put("cards",JSONArray(cards))
            .put("bonus",m.bonus).put("five",m.five).put("fives",stats.seats[m.active].fives).put("finished",m.finished)
        if(m.finished) {
            val rank=m.cards.map{c-> 1+m.cards.count{it.total>c.total}}
            val titles=Titles.assign(m.cards,stats.seats).map{JSONObject().put("id",it.title.id).put("ok",it.deserved).put("v",it.value)}
            val detail=stats.seats.mapIndexed { i,z -> JSONObject().put("rolls",z.rolls).put("turns",z.turns)
                .put("yz",Titles.yahtzees(m.cards[i],z)).put("zeros",z.zeros).put("best",z.bestTurn)
                .put("first",z.firstRoll).put("luck",z.luckPermille) }
            s.put("rank",JSONArray(rank)).put("titles",JSONArray(titles)).put("stats",JSONArray(detail))
        }
        return s.toString()
    }
}
