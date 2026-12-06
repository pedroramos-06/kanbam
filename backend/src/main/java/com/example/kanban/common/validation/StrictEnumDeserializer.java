package com.example.kanban.common.validation;

import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.BeanProperty;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.ValueDeserializer;

/**
 * Accepts only a JSON string that names an enum constant. Jackson would
 * otherwise read a JSON integer as the constant's ordinal, so {@code 1} would
 * silently select the second value instead of failing validation.
 */
public final class StrictEnumDeserializer extends ValueDeserializer<Enum<?>> {

    private final Class<?> enumType;

    public StrictEnumDeserializer() {
        this(null);
    }

    private StrictEnumDeserializer(Class<?> enumType) {
        this.enumType = enumType;
    }

    @Override
    public ValueDeserializer<?> createContextual(DeserializationContext context, BeanProperty property) {
        JavaType type = property == null ? context.getContextualType() : property.getType();
        if (type == null || !type.isEnumType()) {
            throw new IllegalArgumentException(
                    "StrictEnumDeserializer can only deserialize enum properties");
        }
        return new StrictEnumDeserializer(type.getRawClass());
    }

    @Override
    public Enum<?> deserialize(JsonParser parser, DeserializationContext context) throws JacksonException {
        if (!parser.hasToken(JsonToken.VALUE_STRING)) {
            context.reportWrongTokenException(enumType, parser.currentToken(),
                    "expected a JSON string naming a " + enumType.getSimpleName() + " value");
        }
        String value = parser.getString();
        for (Object constant : enumType.getEnumConstants()) {
            Enum<?> candidate = (Enum<?>) constant;
            if (candidate.name().equals(value)) {
                return candidate;
            }
        }
        throw context.weirdStringException(value, enumType,
                "not one of the " + enumType.getSimpleName() + " values");
    }
}
