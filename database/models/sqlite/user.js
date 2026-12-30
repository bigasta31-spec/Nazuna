module.exports = function (sequelize) {
	const { Model, DataTypes } = require("sequelize");
	class userModel extends Model { }
	userModel.init({
		userID: {
			type: DataTypes.STRING,
			primaryKey: true
		},
		name: DataTypes.STRING,
		gender: DataTypes.INTEGER,
		vanity: DataTypes.STRING,
		banned: {
			type: DataTypes.JSON,
			defaultValue: {}
		},
		settings: {
			type: DataTypes.JSON,
			defaultValue: {}
		},
		data: {
			type: DataTypes.JSON,
			defaultValue: {}
		}
	}, {
		sequelize,
		modelName: "user"
	});

	return userModel;
};