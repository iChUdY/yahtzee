package org.json

internal fun serial(x: Any?): dynamic = when(x) {
    is JSONObject -> x.js()
    is JSONArray -> x.js()
    is Long -> x.toDouble()
    else -> x
}

internal fun read(x: dynamic): Any? = when {
    x == null -> null
    js("Array.isArray(x)") as Boolean -> JSONArray((x as Array<dynamic>).map { read(it) })
    jsTypeOf(x) == "object" -> JSONObject().also { obj ->
        for (k in js("Object.keys(x)") as Array<String>) obj.put(k, read(x[k]))
    }
    else -> x
}

class JSONObject(values: Map<String, Any?> = emptyMap()) {
    private val map = values.toMutableMap()
    fun put(k:String,v:Any?):JSONObject { map[k]=v; return this }
    fun get(k:String):Any = requireNotNull(map[k])
    fun has(k:String)=map.containsKey(k)
    fun keys()=map.keys.iterator()
    fun isNull(k:String)=map[k]==null
    fun getInt(k:String)=(get(k) as Number).toInt()
    fun getLong(k:String)=(get(k) as Number).toLong()
    fun getDouble(k:String)=(get(k) as Number).toDouble()
    fun getString(k:String)=get(k) as String
    fun getJSONObject(k:String)=get(k) as JSONObject
    fun getJSONArray(k:String)=get(k) as JSONArray
    fun optJSONArray(k:String)=map[k] as? JSONArray
    fun optInt(k:String, fallback:Int=0)=(map[k] as? Number)?.toInt() ?: fallback
    fun js():dynamic {
        val x=js("Object.create(null)")
        map.forEach { (k,v) -> x[k]=serial(v) }
        return x
    }
    override fun toString()=JSON.stringify(js())
    companion object { val NULL:Any?=null }
}
class JSONArray(values: Collection<Any?> = emptyList()) {
    private val list=values.toMutableList()
    fun put(x:Any?):JSONArray { list.add(x);return this }
    fun length()=list.size
    fun get(i:Int):Any=requireNotNull(list[i])
    fun getJSONObject(i:Int)=get(i) as JSONObject
    fun optJSONObject(i:Int)=list.getOrNull(i) as? JSONObject
    fun js():dynamic=list.map { serial(it) }.toTypedArray()
    override fun toString()=JSON.stringify(js())
}
