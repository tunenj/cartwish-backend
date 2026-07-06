import moongoose from "mongoose";

const productSchema = new moongoose.Schema({
    title : {type : String, required : true, maxlength : 100},
    description : {type : String, required : true, minlength : 50},
})       
